// «Драфт»: запускает UxPlay, ждёт картинку с iPad и открывает сайт, который читает её сам.
import Cocoa

let home = FileManager.default.homeDirectoryForCurrentUser
let env = ProcessInfo.processInfo.environment
// переменные DRAFT_* только для проверки приложения без iPad
let base = env["DRAFT_BASE"].map { URL(fileURLWithPath: $0) } ?? home.appendingPathComponent("Developer/uxplay")
let script = base.appendingPathComponent("Запустить UxPlay.command").path
let binary = base.appendingPathComponent("build/uxplay").path
let site = URL(string: env["DRAFT_URL"] ?? "https://ctyzc.github.io/bs-picks/")!
let title = "OpenGL renderer"
// Профиль только для этого сайта: окно в нём захватывается без вопроса, поэтому другие адреса закрыты.
let profile = env["DRAFT_PROFILE"].map { URL(fileURLWithPath: $0) } ?? home.appendingPathComponent("Library/Application Support/Draft Mac/Chrome")
let hosts = [site.host!, "ctyzc.github.io", "cdn.brawlify.com", "raw.githubusercontent.com", "bs-picks-api.ctyzc.workers.dev"]
let rules = "MAP * ~NOTFOUND , " + Array(Set(hosts)).sorted().map { "EXCLUDE \($0)" }.joined(separator: " , ")

final class App: NSObject, NSApplicationDelegate {
  let panel = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 460, height: 190), styleMask: [.titled, .closable, .miniaturizable], backing: .buffered, defer: false)
  let head = NSTextField(wrappingLabelWithString: ""), text = NSTextField(wrappingLabelWithString: "")
  var ux: Process?, chrome: NSRunningApplication?, shown: Int?, timer: Timer?, waited = 0.0, crashes = 0, quitting = false, awake: NSObjectProtocol?, opening = false

  func say(_ h: String, _ t: String) { head.stringValue = h; text.stringValue = t }
  func applicationDidFinishLaunching(_ n: Notification) {
    let menu = NSMenu(), item = NSMenuItem(), sub = NSMenu()
    sub.addItem(withTitle: "Показать окно «Драфт»", action: #selector(show), keyEquivalent: "0").target = self
    sub.addItem(withTitle: "Завершить «Драфт»", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    item.submenu = sub; menu.addItem(item); NSApp.mainMenu = menu
    head.font = .boldSystemFont(ofSize: 18); text.font = .systemFont(ofSize: 14)
    head.frame = NSRect(x: 24, y: 128, width: 412, height: 40); text.frame = NSRect(x: 24, y: 16, width: 412, height: 108)
    panel.title = "Драфт"; panel.isReleasedWhenClosed = false; panel.contentView!.addSubview(head); panel.contentView!.addSubview(text); panel.center(); show()
    guard FileManager.default.isExecutableFile(atPath: binary), FileManager.default.fileExists(atPath: script) else { return say("Не нашёл UxPlay", "Должен лежать в папке Developer/uxplay. Напиши Claude, он вернёт его на место.") }
    guard NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.google.Chrome") != nil else { return say("Нужен Google Chrome", "Без него сайт не сможет сам взять картинку с iPad.") }
    awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleDisplaySleepDisabled], reason: "Идёт драфт")
    // UxPlay, оставшийся от прошлого запуска, держит порт; чужие программы не трогаем
    let k = Process(); k.executableURL = URL(fileURLWithPath: "/usr/bin/pkill"); k.arguments = ["-x", "-U", String(getuid()), "uxplay"]; try? k.run(); k.waitUntilExit()
    DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.launch(); self.timer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { _ in self.tick() } }
  }
  @objc func show() { panel.makeKeyAndOrderFront(nil); NSApp.activate(ignoringOtherApps: true) }
  func launch() {
    let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = [script]
    // журнал каждый раз с начала, чтобы не рос
    let log = base.appendingPathComponent("uxplay.log"); FileManager.default.createFile(atPath: log.path, contents: nil)
    if let h = try? FileHandle(forWritingTo: log) { p.standardOutput = h; p.standardError = h }
    p.terminationHandler = { _ in DispatchQueue.main.async { self.died() } }
    do { try p.run(); ux = p; waiting() } catch { say("UxPlay не запустился", error.localizedDescription) }
  }
  func waiting() { waited = 0; say("Жду iPad", "На iPad открой Пункт управления, нажми «Повтор экрана» и выбери Draft Mac. Дальше всё произойдёт само.") }
  func died() {
    ux = nil; if quitting { return }; crashes += 1
    if crashes > 5 { show(); return say("UxPlay не держится", "Он закрылся несколько раз подряд. Перезапусти «Драфт», а если не поможет, подключи iPad кабелем.") }
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { if !self.quitting { self.launch() } }
  }
  /** Окно с картинкой: номер, либо nil. Названия окон не читаем, разрешение на запись экрана не нужно. */
  func picture() -> Int? {
    guard let pid = ux?.processIdentifier, let l = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] else { return nil }
    for w in l where (w[kCGWindowOwnerPID as String] as? Int32) == pid && (w[kCGWindowLayer as String] as? Int) == 0 {
      if let b = w[kCGWindowBounds as String] as? [String: Double], (b["Width"] ?? 0) > 300, (b["Height"] ?? 0) > 200 { return w[kCGWindowNumber as String] as? Int }
    }
    return nil
  }
  var stable: Int?, count = 0
  func tick() {
    let w = picture()
    if w == stable { count += 1 } else { stable = w; count = 0 }
    // ждём, пока окно простоит секунду: в первый миг видео ещё не пошло
    if let w, w != shown, count >= 2, !opening { crashes = 0; shown = w; openSite() }
    if w == nil, count >= 2, shown != nil { shown = nil; waiting() }
    if w == nil, ux != nil { waited += 0.5; if waited == 60 { show(); say("iPad пока не подключился", "Проверь: Mac и iPad в одной сети Wi-Fi; на iPad в «Повторе экрана» выбран Draft Mac; если Mac спрашивал про входящие соединения или локальную сеть, надо разрешить.") } }
  }
  func openSite() {
    opening = true; say("Картинка есть", "Открываю сайт.")
    var u = URLComponents(url: site, resolvingAgainstBaseURL: false)!; u.fragment = "auto"
    let f = (NSScreen.main ?? NSScreen.screens[0]).visibleFrame, full = NSScreen.screens[0].frame
    let c = NSWorkspace.OpenConfiguration(); c.createsNewApplicationInstance = true
    c.arguments = ["--user-data-dir=\(profile.path)", "--no-first-run", "--no-default-browser-check", "--disable-sync", "--auto-select-window-capture-source-by-title=\(title)", "--host-resolver-rules=\(rules)",
      "--window-position=\(Int(f.minX)),\(Int(full.maxY - f.maxY))", "--window-size=\(Int(f.width)),\(Int(f.height))", "--app=\(u.string!)"] + (env["DRAFT_EXTRA"].map { [$0] } ?? [])
    try? FileManager.default.createDirectory(at: profile, withIntermediateDirectories: true)
    let app = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.google.Chrome")!
    NSWorkspace.shared.openApplication(at: app, configuration: c) { r, e in DispatchQueue.main.async {
      self.opening = false
      if let e { self.shown = nil; self.show(); self.say("Chrome не открылся", e.localizedDescription); return }
      // при повторном подключении окно открывает уже работающий Chrome этого профиля, а новый процесс сразу выходит
      if self.chrome == nil || self.chrome!.isTerminated { self.chrome = r }
      self.say("Играй", "Сайт читает iPad сам. Когда закончишь, заверши «Драфт»: он закроет и сайт, и UxPlay."); self.panel.miniaturize(nil)
    } }
  }
  func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows: Bool) -> Bool { show(); return true }
  func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { false }
  func applicationWillTerminate(_ n: Notification) { quitting = true; timer?.invalidate(); ux?.terminate(); chrome?.terminate() }
}
// Обычный kill тоже должен убрать за собой UxPlay
let app = NSApplication.shared, d = App(); app.delegate = d; app.setActivationPolicy(.regular)
signal(SIGTERM, SIG_IGN); let src = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main); src.setEventHandler { NSApp.terminate(nil) }; src.resume()
app.run()
