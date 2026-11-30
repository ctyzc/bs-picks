// «Драфт»: принимает картинку iPad через UxPlay и отдаёт кадры сайту внутри этого Mac. Окно захватывать не нужно, браузер любой.
import Cocoa
import Network

let env = ProcessInfo.processInfo.environment
let home = FileManager.default.homeDirectoryForCurrentUser
// переменные DRAFT_* только для проверки приложения без iPad
let base = env["DRAFT_BASE"].map { URL(fileURLWithPath: $0) } ?? home.appendingPathComponent("Developer/uxplay")
let script = base.appendingPathComponent("Запустить UxPlay.command").path
let binary = base.appendingPathComponent("build/uxplay").path
let site = env["DRAFT_URL"] ?? "https://ctyzc.github.io/bs-picks/"
let ingestPort: UInt16 = 35110, servePort: UInt16 = 47821, maxFrame = 8_000_000
// кадры отдаём только нашему сайту и его локальной копии
let origins: Set<String> = ["https://ctyzc.github.io", "http://localhost:5199"]
// стандартное окно UxPlay заменено цепочкой: 10 кадров в секунду шириной 1500, JPEG, в это приложение
let sink = "identity ! videorate drop-only=true max-rate=10 ! videoscale ! video/x-raw,width=1500,pixel-aspect-ratio=1/1 ! videoconvert ! jpegenc quality=90 ! multipartmux boundary=f ! tcpclientsink host=127.0.0.1 port=\(ingestPort)"

// звук: обычный вывод после одной заминки Wi-Fi навсегда отставал ещё на 0,2–0,3 с. Лишнее выбрасываем, буфер короткий
let sound = "queue leaky=downstream max-size-buffers=2 max-size-time=0 max-size-bytes=0 ! osxaudiosink buffer-time=40000 latency-time=10000"

func local(_ port: UInt16) throws -> NWListener {
  let p = NWParameters.tcp; p.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: NWEndpoint.Port(rawValue: port)!); p.allowLocalEndpointReuse = true
  return try NWListener(using: p)
}
/// Сигнал «твой ход»: Firefox не даёт сайту звучать без нажатия. Чаще раза в секунду не звучит.
var chimed = Date.distantPast, chimes = 0
func chime(_ pick: Bool) {
  guard Date().timeIntervalSince(chimed) > 1, let s = NSSound(named: pick ? "Glass" : "Tink") else { return }
  chimed = Date(); s.stop(); if env["DRAFT_LOG"] != nil { s.volume = 0 }; let ok = s.play()
  // переменная DRAFT_LOG только для проверки
  chimes += 1; if let f = env["DRAFT_LOG"] { try? "\(chimes) \(pick ? "pick" : "ban") \(ok)".write(toFile: f, atomically: true, encoding: .utf8) }
}
/// Последний кадр и те, кто его ждёт. Всё на главной очереди.
final class Frames {
  var jpeg = Data(), seq = 0, source: ObjectIdentifier?, onStart: (() -> Void)?, onStop: (() -> Void)?
  var waiters: [(after: Int, reply: (Data?, Int) -> Void, until: Date)] = []
  func put(_ d: Data, from: ObjectIdentifier) {
    let fresh = source == nil; source = from; jpeg = d; seq += 1; if fresh { onStart?() }
    let w = waiters; waiters = []; for x in w { x.reply(jpeg, seq) }
  }
  func gone(_ id: ObjectIdentifier) { if source == id { source = nil; jpeg = Data(); let w = waiters; waiters = []; for x in w { x.reply(nil, seq) }; onStop?() } }
  func ask(after: Int, _ reply: @escaping (Data?, Int) -> Void) {
    if source == nil { reply(nil, seq) } else if after != seq { reply(jpeg, seq) } else { waiters.append((after, reply, Date().addingTimeInterval(2))) }
  }
  /// Экран iPad не менялся две секунды: отдаём прежний кадр, чтобы сайт знал, что связь жива.
  func sweep() { let now = Date(), old = waiters.filter { $0.until <= now }; waiters.removeAll { $0.until <= now }; for x in old { x.reply(source == nil ? nil : jpeg, seq) } }
}
/// Поток multipart от UxPlay.
final class Ingest {
  let c: NWConnection, f: Frames; var buf = Data()
  init(_ c: NWConnection, _ f: Frames) { self.c = c; self.f = f }
  func start(_ done: @escaping () -> Void) {
    c.stateUpdateHandler = { s in switch s { case .failed, .cancelled: self.f.gone(ObjectIdentifier(self)); done(); default: break } }
    c.start(queue: .main); read()
  }
  func read() {
    c.receive(minimumIncompleteLength: 1, maximumLength: 1 << 18) { d, _, end, e in
      if let d { self.buf.append(d); if !self.parse() { return self.c.cancel() } }
      if end || e != nil { self.c.cancel() } else { self.read() }
    }
  }
  func parse() -> Bool {
    while true {
      guard let h = buf.range(of: Data("\r\n\r\n".utf8)) else { return buf.count < 4096 }
      let head = String(decoding: buf[buf.startIndex..<h.lowerBound], as: UTF8.self).lowercased()
      guard let r = head.range(of: "content-length: "), let n = Int(head[r.upperBound...].prefix { $0.isNumber }), n > 0, n < maxFrame else { return false }
      guard buf.distance(from: h.upperBound, to: buf.endIndex) >= n else { return true }
      let e = buf.index(h.upperBound, offsetBy: n), j = Data(buf[h.upperBound..<e]); buf = Data(buf[e...])
      if j.starts(with: [0xFF, 0xD8]) { f.put(j, from: ObjectIdentifier(self)) }
    }
  }
}
/// Один запрос сайта за другим по одному соединению.
final class Client {
  let c: NWConnection, f: Frames; var buf = Data()
  init(_ c: NWConnection, _ f: Frames) { self.c = c; self.f = f }
  func start(_ done: @escaping () -> Void) { c.stateUpdateHandler = { s in switch s { case .failed, .cancelled: done(); default: break } }; c.start(queue: .main); read() }
  func read() {
    c.receive(minimumIncompleteLength: 1, maximumLength: 1 << 14) { d, _, end, e in
      if let d { self.buf.append(d) }
      if let h = self.buf.range(of: Data("\r\n\r\n".utf8)) { let t = String(decoding: self.buf[self.buf.startIndex..<h.lowerBound], as: UTF8.self); self.buf = Data(self.buf[h.upperBound...]); self.serve(t) }
      else if end || e != nil || self.buf.count > 16384 { self.c.cancel() } else { self.read() }
    }
  }
  func serve(_ t: String) {
    let l = t.components(separatedBy: "\r\n"), first = l[0].split(separator: " "); var h: [String: String] = [:]
    for x in l.dropFirst() { if let i = x.firstIndex(of: ":") { h[x[..<i].lowercased()] = x[x.index(after: i)...].trimmingCharacters(in: .whitespaces) } }
    // Host проверяем, чтобы чужой сайт не притворился локальным через подмену DNS
    guard first.count == 3, let o = h["origin"], origins.contains(o), h["host"] == "127.0.0.1:\(servePort)" else { return send(403, [], nil, close: true) }
    let cors = ["Access-Control-Allow-Origin: \(o)", "Vary: Origin", "Access-Control-Expose-Headers: X-Seq", "Access-Control-Allow-Local-Network: true", "Access-Control-Allow-Private-Network: true"]
    if first[0] == "OPTIONS" { return send(204, cors + ["Access-Control-Allow-Methods: GET", "Access-Control-Max-Age: 600"], nil) }
    let p = first[1].split(separator: "?", maxSplits: 1); guard first[0] == "GET", p.first == "/frame" || p.first == "/ping" else { return send(404, cors, nil, close: true) }
    if p.first == "/ping" { chime(p.count > 1 && p[1] == "k=pick"); return send(204, cors, nil) }
    let after = p.count > 1 && p[1].hasPrefix("after=") ? Int(p[1].dropFirst(6)) ?? -1 : -1
    f.ask(after: after) { d, s in d == nil ? self.send(204, cors, nil) : self.send(200, cors + ["Content-Type: image/jpeg", "X-Seq: \(s)"], d) }
  }
  func send(_ code: Int, _ head: [String], _ body: Data?, close: Bool = false) {
    var o = Data((["HTTP/1.1 \(code) x", "Cache-Control: no-store", "X-Content-Type-Options: nosniff"] + (code == 204 ? [] : ["Content-Length: \(body?.count ?? 0)"]) + (close ? ["Connection: close"] : []) + head).joined(separator: "\r\n").appending("\r\n\r\n").utf8); if let body { o.append(body) }
    c.send(content: o, completion: .contentProcessed { e in if e != nil || close { self.c.cancel() } else { self.read() } })
  }
}

final class App: NSObject, NSApplicationDelegate {
  let panel = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 460, height: 190), styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
  let head = NSTextField(wrappingLabelWithString: ""), text = NSTextField(wrappingLabelWithString: "")
  let frames = Frames(); var keep: [ObjectIdentifier: AnyObject] = [:], listeners: [NWListener] = []
  var ux: Process?, timer: Timer?, waited = 0.0, crashes = 0, quitting = false, awake: NSObjectProtocol?, opened = false, stuck = false

  func say(_ h: String, _ t: String) { head.stringValue = h; text.stringValue = t }
  func applicationDidFinishLaunching(_ n: Notification) {
    let menu = NSMenu(), item = NSMenuItem(), sub = NSMenu()
    sub.addItem(withTitle: "Открыть сайт", action: #selector(openSite), keyEquivalent: "o").target = self
    sub.addItem(withTitle: "Показать окно «Драфт»", action: #selector(show), keyEquivalent: "0").target = self
    sub.addItem(withTitle: "Завершить «Драфт»", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    item.submenu = sub; menu.addItem(item); NSApp.mainMenu = menu
    head.font = .boldSystemFont(ofSize: 18); text.font = .systemFont(ofSize: 14)
    head.frame = NSRect(x: 24, y: 128, width: 412, height: 40); text.frame = NSRect(x: 24, y: 16, width: 412, height: 108)
    panel.title = "Драфт"; panel.isReleasedWhenClosed = false; panel.contentView!.addSubview(head); panel.contentView!.addSubview(text); panel.center(); show()
    guard FileManager.default.isExecutableFile(atPath: binary), FileManager.default.fileExists(atPath: script) else { return say("Не нашёл UxPlay", "Должен лежать в папке Developer/uxplay. Напиши Claude, он вернёт его на место.") }
    awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled], reason: "Идёт драфт")
    frames.onStart = { self.crashes = 0; self.say("Картинка есть", "Играй. Сайт читает iPad сам. Когда закончишь, заверши «Драфт»."); if !self.opened { self.openSite() } }
    frames.onStop = { if !self.quitting { self.waiting() } }
    listen(ingestPort) { c in let x = Ingest(c, self.frames); self.keep[ObjectIdentifier(x)] = x; x.start { [weak x] in if let x { self.keep[ObjectIdentifier(x)] = nil } } }
    listen(servePort) { c in let x = Client(c, self.frames); self.keep[ObjectIdentifier(x)] = x; x.start { [weak x] in if let x { self.keep[ObjectIdentifier(x)] = nil } } }
    // UxPlay, оставшийся от прошлого запуска, держит порт
    let k = Process(); k.executableURL = URL(fileURLWithPath: "/usr/bin/pkill"); k.arguments = ["-x", "-U", String(getuid()), "uxplay"]; try? k.run(); k.waitUntilExit()
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { if self.stuck { return }; self.launch(); self.timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { _ in self.tick() } }
  }
  func listen(_ port: UInt16, _ on: @escaping (NWConnection) -> Void) {
    func fail() { stuck = true; say("Порт занят", "Похоже, «Драфт» уже запущен или порт \(port) занят другой программой. Заверши её и открой «Драфт» снова.") }
    guard let l = try? local(port) else { return fail() }
    l.newConnectionHandler = on; l.stateUpdateHandler = { if case .failed = $0 { fail() } }; l.start(queue: .main); listeners.append(l)
  }
  @objc func show() { panel.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
  func launch() {
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = [script, "-vs", sink, "-as", sound]
    // журнал каждый раз с начала, чтобы не рос
    let log = base.appendingPathComponent("uxplay.log"); FileManager.default.createFile(atPath: log.path, contents: nil)
    if let h = try? FileHandle(forWritingTo: log) { p.standardOutput = h; p.standardError = h }
    p.terminationHandler = { _ in DispatchQueue.main.async { self.died() } }
    do { try p.run(); ux = p; waiting() } catch { say("UxPlay не запустился", error.localizedDescription) }
  }
  func waiting() { waited = 0; say("Жду iPad", "На iPad открой Пункт управления, нажми «Повтор экрана» и выбери Draft Mac. Сайт откроется сам.") }
  func died() {
    ux = nil; if quitting { return }; crashes += 1
    if crashes > 5 { show(); return say("UxPlay не держится", "Он закрылся несколько раз подряд. Перезапусти «Драфт», а если не поможет, подключи iPad кабелем.") }
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { if !self.quitting { self.launch() } }
  }
  func tick() {
    frames.sweep()
    if frames.source == nil, ux != nil { waited += 0.5; if waited == 60 { show(); say("iPad пока не подключился", "Проверь: Mac и iPad в одной сети Wi-Fi; на iPad в «Повторе экрана» выбран Draft Mac; если Mac спрашивал про входящие соединения или локальную сеть, надо разрешить.") } }
  }
  /// Firefox, а если его нет, браузер по умолчанию. Профиль обычный: там тег и отметки.
  @objc func openSite() {
    opened = true; let u = URL(string: site + "#draft")!
    if let f = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "org.mozilla.firefox"), env["DRAFT_NOOPEN"] == nil { NSWorkspace.shared.open([u], withApplicationAt: f, configuration: NSWorkspace.OpenConfiguration()) }
    else if env["DRAFT_NOOPEN"] == nil { NSWorkspace.shared.open(u) }
    panel.miniaturize(nil)
  }
  func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool { show(); return true }
  func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { false }
  func applicationWillTerminate(_ n: Notification) { quitting = true; timer?.invalidate(); ux?.terminate() }
}
let app = NSApplication.shared, d = App(); app.delegate = d; app.setActivationPolicy(.regular)
// обычный kill тоже должен убрать за собой UxPlay
signal(SIGTERM, SIG_IGN); let src = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main); src.setEventHandler { NSApp.terminate(nil) }; src.resume()
app.run()
