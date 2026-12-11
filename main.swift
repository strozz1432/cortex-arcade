import Cocoa
import WebKit
import Security

// Native window around index.html, plus the Study Lab bridge:
// file storage, and AI calls through the Claude CLI login or an Anthropic API key.
// Everything lives in ~/Library/Application Support/CortexArcade/

let fm = FileManager.default
let saveDir = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("CortexArcade")
let saveFile = saveDir.appendingPathComponent("save.json")
let studyFile = saveDir.appendingPathComponent("study.json")
let cfgFile = saveDir.appendingPathComponent("ai.json")
let workDir = saveDir.appendingPathComponent("workspace")

let okExt: Set<String> = ["pdf", "png", "jpg", "jpeg", "gif", "webp", "txt", "md", "csv", "tex", "json", "html"]
let imageTypes = ["png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif", "webp": "image/webp"]
let cliAlias = ["opus": "opus", "sonnet": "sonnet", "haiku": "haiku", "fable": "fable"]
let apiModel = ["opus": "claude-opus-5-5", "sonnet": "claude-sonnet-5-5", "haiku": "claude-haiku-5-5", "fable": "claude-fable-5-2"]

func cleanID(_ v: Any?) -> String { String((v as? String ?? "").filter { $0.isLetter || $0.isNumber }.prefix(40)) }
func cleanName(_ v: Any?) -> String {
    let n = ((v as? String ?? "") as NSString).lastPathComponent
    return (n == "." || n == "..") ? "" : n
}
func fileInfo(_ u: URL) -> [String: Any] {
    let size = ((try? fm.attributesOfItem(atPath: u.path))?[.size] as? NSNumber)?.intValue ?? 0
    return ["name": u.lastPathComponent, "size": size]
}

// ---- config and key ----
func loadCfg() -> (provider: String, model: String) {
    if let d = try? Data(contentsOf: cfgFile), let j = try? JSONSerialization.jsonObject(with: d) as? [String: String] {
        return (j["provider"] == "api" ? "api" : "cli", cliAlias[j["model"] ?? ""] != nil ? j["model"]! : "opus")
    }
    return ("cli", "opus")
}
func saveCfg(provider: String, model: String) {
    if let d = try? JSONSerialization.data(withJSONObject: ["provider": provider, "model": model]) { try? d.write(to: cfgFile) }
}
let keyQuery: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                               kSecAttrService as String: "local.cortexarcade.anthropic",
                               kSecAttrAccount as String: "api-key"]
func keySet(_ k: String) {
    SecItemDelete(keyQuery as CFDictionary)
    if !k.isEmpty { var a = keyQuery; a[kSecValueData as String] = k.data(using: .utf8)!; SecItemAdd(a as CFDictionary, nil) }
}
func keyGet() -> String? {
    var q = keyQuery; q[kSecReturnData as String] = true; q[kSecMatchLimit as String] = kSecMatchLimitOne
    var out: AnyObject?
    guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
    return String(data: d, encoding: .utf8)
}

// ---- Claude CLI ----
func findClaude() -> String? {
    let home = fm.homeDirectoryForCurrentUser.path
    for p in ["\(home)/.local/bin/claude", "/opt/homebrew/bin/claude", "/usr/local/bin/claude", "\(home)/.claude/local/claude"]
    where fm.isExecutableFile(atPath: p) { return p }
    let p = Process(); let pipe = Pipe()
    p.executableURL = URL(fileURLWithPath: "/bin/zsh"); p.arguments = ["-lc", "command -v claude"]
    p.standardOutput = pipe; p.standardError = FileHandle.nullDevice
    guard (try? p.run()) != nil else { return nil }
    let out = String(data: pipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    p.waitUntilExit()
    return fm.isExecutableFile(atPath: out) ? out : nil
}

func runCLI(prompt: String, system: String, dir: URL, readFiles: Bool, model: String) -> [String: Any] {
    guard let claude = findClaude() else {
        return ["error": "Claude Code was not found on this Mac. Install it and sign in, or switch to an API key in AI CONNECTION."]
    }
    let p = Process()
    p.executableURL = URL(fileURLWithPath: claude)
    var args = ["-p", "--output-format", "json", "--model", cliAlias[model] ?? "opus", "--strict-mcp-config",
                "--no-session-persistence", "--setting-sources", "", "--system-prompt", system]
    args += readFiles ? ["--tools", "Read", "--allowedTools", "Read"] : ["--tools", ""]
    p.arguments = args
    p.currentDirectoryURL = dir
    var env = ProcessInfo.processInfo.environment.filter { !$0.key.hasPrefix("CLAUDE") }
    env["PATH"] = "\((claude as NSString).deletingLastPathComponent):/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
    p.environment = env
    let inPipe = Pipe(), outPipe = Pipe(), errPipe = Pipe()
    p.standardInput = inPipe; p.standardOutput = outPipe; p.standardError = errPipe
    do { try p.run() } catch { return ["error": "Could not start Claude Code: \(error.localizedDescription)"] }
    var errData = Data()
    let errDone = DispatchSemaphore(value: 0)
    DispatchQueue.global().async { errData = errPipe.fileHandleForReading.readDataToEndOfFile(); errDone.signal() }
    inPipe.fileHandleForWriting.write(prompt.data(using: .utf8)!)
    try? inPipe.fileHandleForWriting.close()
    let outData = outPipe.fileHandleForReading.readDataToEndOfFile()
    p.waitUntilExit(); errDone.wait()
    if let j = try? JSONSerialization.jsonObject(with: outData) as? [String: Any] {
        let text = j["result"] as? String ?? ""
        if (j["is_error"] as? Bool) == true || text.isEmpty {
            return ["error": text.isEmpty ? "Claude Code returned nothing (\(j["subtype"] as? String ?? "unknown"))." : text]
        }
        return ["text": text]
    }
    let raw = (String(data: outData, encoding: .utf8) ?? "") + (String(data: errData, encoding: .utf8) ?? "")
    return ["error": "Claude Code failed: " + String(raw.trimmingCharacters(in: .whitespacesAndNewlines).prefix(400))]
}

// ---- Anthropic API (streaming) ----
func runAPI(prompt: String, system: String, files: [URL], model: String, progress: @escaping (Int) -> Void) async -> [String: Any] {
    guard let key = keyGet(), !key.isEmpty else {
        return ["error": "No API key is saved. Add one in AI CONNECTION, or switch to the Claude Code login."]
    }
    var content: [[String: Any]] = []
    var total = 0
    for u in files {
        guard let d = try? Data(contentsOf: u) else { return ["error": "Could not read \(u.lastPathComponent)."] }
        total += d.count
        let ext = u.pathExtension.lowercased()
        content.append(["type": "text", "text": "File: \(u.lastPathComponent)"])
        if ext == "pdf" {
            content.append(["type": "document", "source": ["type": "base64", "media_type": "application/pdf", "data": d.base64EncodedString()]])
        } else if let mt = imageTypes[ext] {
            content.append(["type": "image", "source": ["type": "base64", "media_type": mt, "data": d.base64EncodedString()]])
        } else {
            content.append(["type": "text", "text": String(data: d, encoding: .utf8) ?? String(decoding: d, as: UTF8.self)])
        }
    }
    if total > 22_000_000 {
        return ["error": "These files add up to \(total / 1_000_000) MB, more than one API request can carry (about 22 MB). Split the folder, or switch to the Claude Code login, which reads files one at a time."]
    }
    content.append(["type": "text", "text": prompt])
    let id = apiModel[model] ?? "claude-opus-5-5"
    var body: [String: Any] = ["model": id, "max_tokens": 64000, "stream": true, "system": system,
                               "output_config": ["effort": "medium"],
                               "messages": [["role": "user", "content": content]]]
    var req = URLRequest(url: URL(string: "https://api.anthropic.com/v1/messages")!)
    req.httpMethod = "POST"; req.timeoutInterval = 900
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.setValue(key, forHTTPHeaderField: "x-api-key")
    req.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
    if model != "haiku" {   // if a safety classifier declines, let the API retry on its default fallback model
        body["fallbacks"] = "default"
        req.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta")
    }
    req.httpBody = try? JSONSerialization.data(withJSONObject: body)
    do {
        let (bytes, resp) = try await URLSession.shared.bytes(for: req)
        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        if status != 200 {
            var raw = ""
            for try await line in bytes.lines { raw += line }
            let msg = ((try? JSONSerialization.jsonObject(with: Data(raw.utf8)) as? [String: Any])?["error"] as? [String: Any])?["message"] as? String
            switch status {
            case 401: return ["error": "The API key was rejected. Check it in AI CONNECTION."]
            case 429: return ["error": "Rate limited by the API. Wait a minute and try again."]
            case 529: return ["error": "The API is overloaded right now. Try again shortly."]
            default: return ["error": "API error \(status): \(msg ?? String(raw.prefix(300)))"]
            }
        }
        var text = "", stop = ""
        for try await line in bytes.lines {
            guard line.hasPrefix("data: "), let j = try? JSONSerialization.jsonObject(with: Data(line.dropFirst(6).utf8)) as? [String: Any] else { continue }
            let type = j["type"] as? String
            if type == "content_block_delta", let d = j["delta"] as? [String: Any], d["type"] as? String == "text_delta" {
                text += d["text"] as? String ?? ""
                progress(text.count)
            } else if type == "message_delta", let d = j["delta"] as? [String: Any], let s = d["stop_reason"] as? String {
                stop = s
            } else if type == "error", let e = j["error"] as? [String: Any] {
                return ["error": "API error: \(e["message"] as? String ?? "unknown")"]
            }
        }
        if stop == "refusal" { return ["error": "The model declined this request."] }
        if stop == "max_tokens" { return ["error": "The answer was cut off because it was too long. Try again with fewer files or topics."] }
        return text.isEmpty ? ["error": "The API returned no text."] : ["text": text]
    } catch {
        return ["error": "Network problem: \(error.localizedDescription)"]
    }
}

class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!

    func applicationDidFinishLaunching(_ note: Notification) {
        try? fm.createDirectory(at: workDir, withIntermediateDirectories: true)

        let cfg = WKWebViewConfiguration()
        let ucc = WKUserContentController()
        ucc.add(self, name: "save")
        ucc.addScriptMessageHandler(self, contentWorld: .page, name: "native")
        if let saved = try? String(contentsOf: saveFile, encoding: .utf8),
           let data = try? JSONSerialization.data(withJSONObject: [saved]),
           let lit = String(data: data, encoding: .utf8) {
            ucc.addUserScript(WKUserScript(source: "window.__NATIVE_SAVE__ = \(lit)[0];",
                                           injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        cfg.userContentController = ucc
        cfg.mediaTypesRequiringUserActionForPlayback = []

        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Cortex Arcade"
        window.minSize = NSSize(width: 820, height: 640)
        window.backgroundColor = NSColor(red: 0.102, green: 0.086, blue: 0.188, alpha: 1)
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("CortexArcadeMain")
        window.makeKeyAndOrderFront(nil)

        let url = Bundle.main.url(forResource: "index", withExtension: "html")!
        web.loadFileURL(url, allowingReadAccessTo: url.deletingLastPathComponent())
        NSApp.activate(ignoringOtherApps: true)
    }

    // Developer self-test: CORTEX_SELFTEST=/path/to/script.js runs that script in the page once and writes its result to script.js.out
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let path = ProcessInfo.processInfo.environment["CORTEX_SELFTEST"], let js = try? String(contentsOfFile: path, encoding: .utf8) else { return }
        webView.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { result in
            var out = ""
            switch result { case .success(let v): out = "\(v)"; case .failure(let e): out = "ERROR \(e)" }
            try? out.write(toFile: path + ".out", atomically: true, encoding: .utf8)
        }
    }

    // game progress (fire and forget)
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        if m.frameInfo.isMainFrame, m.name == "save", let s = m.body as? String { try? s.write(to: saveFile, atomically: true, encoding: .utf8) }
    }

    // Study Lab bridge: every call gets a reply
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage, replyHandler reply: @escaping (Any?, String?) -> Void) {
        guard m.frameInfo.isMainFrame else { return reply(nil, "not allowed") }
        guard let b = m.body as? [String: Any], let op = b["op"] as? String else { return reply(nil, "bad message") }
        let folder = cleanID(b["folder"]), name = cleanName(b["name"])
        let dir = workDir.appendingPathComponent(folder)
        switch op {
        case "load":
            reply(try? String(contentsOf: studyFile, encoding: .utf8), nil)
        case "save":
            if let s = b["data"] as? String { try? s.write(to: studyFile, atomically: true, encoding: .utf8) }
            reply(true, nil)
        case "status":
            let cfg = loadCfg()
            reply(["cli": findClaude() != nil, "provider": cfg.provider, "model": cfg.model, "hasKey": !(keyGet() ?? "").isEmpty], nil)
        case "config":
            let cur = loadCfg()
            saveCfg(provider: b["provider"] as? String ?? cur.provider, model: b["model"] as? String ?? cur.model)
            if let k = b["key"] as? String { keySet(k.trimmingCharacters(in: .whitespacesAndNewlines)) }
            reply(true, nil)
        case "pick":
            guard !folder.isEmpty else { return reply(nil, "no folder") }
            let panel = NSOpenPanel()
            panel.allowsMultipleSelection = true; panel.canChooseDirectories = false
            panel.message = "Choose PDFs, images or text notes"
            var added: [[String: Any]] = [], skipped: [String] = []
            if panel.runModal() == .OK {
                try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
                for u in panel.urls {
                    guard okExt.contains(u.pathExtension.lowercased()) else { skipped.append(u.lastPathComponent); continue }
                    let dest = dir.appendingPathComponent(u.lastPathComponent)
                    try? fm.removeItem(at: dest)
                    if (try? fm.copyItem(at: u, to: dest)) != nil { added.append(fileInfo(dest)) } else { skipped.append(u.lastPathComponent) }
                }
            }
            reply(["added": added, "skipped": skipped], nil)
        case "write":
            guard !folder.isEmpty, !name.isEmpty, let d = Data(base64Encoded: b["b64"] as? String ?? "") else { return reply(nil, "bad file") }
            try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
            let dest = dir.appendingPathComponent(name)
            do { try d.write(to: dest); reply(fileInfo(dest), nil) } catch { reply(nil, error.localizedDescription) }
        case "move":
            let to = cleanID(b["to"])
            guard !folder.isEmpty, !to.isEmpty, !name.isEmpty else { return reply(nil, "bad move") }
            let toDir = workDir.appendingPathComponent(to)
            try? fm.createDirectory(at: toDir, withIntermediateDirectories: true)
            let dest = toDir.appendingPathComponent(name)
            try? fm.removeItem(at: dest)
            do { try fm.moveItem(at: dir.appendingPathComponent(name), to: dest); reply(fileInfo(dest), nil) } catch { reply(nil, error.localizedDescription) }
        case "rm":
            if !folder.isEmpty, !name.isEmpty { try? fm.removeItem(at: dir.appendingPathComponent(name)) }
            reply(true, nil)
        case "rmdir":
            if !folder.isEmpty { try? fm.removeItem(at: dir) }
            reply(true, nil)
        case "reveal":
            if !folder.isEmpty { try? fm.createDirectory(at: dir, withIntermediateDirectories: true); NSWorkspace.shared.open(dir) }
            reply(true, nil)
        case "ai":
            let prompt = b["prompt"] as? String ?? "", system = b["system"] as? String ?? ""
            let names = (b["files"] as? [String] ?? []).map { cleanName($0) }.filter { !$0.isEmpty }
            let cfg = loadCfg()
            let cwd = folder.isEmpty ? workDir : dir
            if cfg.provider == "api" {
                let urls = names.map { dir.appendingPathComponent($0) }
                Task {
                    let r = await runAPI(prompt: prompt, system: system, files: urls, model: cfg.model) { n in
                        if n % 40 < 4 { DispatchQueue.main.async { self.web.evaluateJavaScript("window.__aiProgress&&window.__aiProgress(\(n))") } }
                    }
                    DispatchQueue.main.async { reply(r, nil) }
                }
            } else {
                DispatchQueue.global().async {
                    let r = runCLI(prompt: prompt, system: system, dir: cwd, readFiles: !names.isEmpty, model: cfg.model)
                    DispatchQueue.main.async { reply(r, nil) }
                }
            }
        default:
            reply(nil, "unknown op")
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)

let mainMenu = NSMenu()
let appItem = NSMenuItem()
mainMenu.addItem(appItem)
let appMenu = NSMenu()
appMenu.addItem(NSMenuItem(title: "Quit Cortex Arcade", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
appItem.submenu = appMenu
// Edit menu so paste works in text fields (API key, folder names)
let editItem = NSMenuItem()
mainMenu.addItem(editItem)
let editMenu = NSMenu(title: "Edit")
editMenu.addItem(NSMenuItem(title: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
editMenu.addItem(NSMenuItem(title: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
editMenu.addItem(NSMenuItem(title: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
editMenu.addItem(NSMenuItem(title: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))
editItem.submenu = editMenu
app.mainMenu = mainMenu

app.run()
