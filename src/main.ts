import { App, Editor, MarkdownFileInfo, MarkdownView, Plugin, PluginManifest, TFile, WorkspaceLeaf, WorkspaceWindow } from 'obsidian';

// key: name of link, value: actual link
type fileLinks = Map<string, string>

export default class Relink extends Plugin {
	files: Map<string, fileLinks>
	lastCursorLine: number

	constructor(app: App, manifest: PluginManifest) {
		super(app, manifest);
		this.files = new Map<string, fileLinks>();
	}

	async onload() {
		this.app.workspace.onLayoutReady(() => {
			this.registerEvent(this.app.workspace.on("file-open", this.onFileOpened, this));
			this.registerEvent(this.app.workspace.on("editor-change", this.onFileModified, this))

			// Manually trigger if file is open on startup
			this.onFileOpened(this.app.workspace.getActiveFile());
		});
	}

	onunload() {}

	async onFileOpened(file: TFile | null) {
		if (file == null) return;

	    // Load links if file is not in cache
		if (!this.files.has(file.path)) {
			const content = await this.app.vault.cachedRead(file)
			const wikilinks = content.match(/\[\[[^\[\]]+\]\]/g);
			if (wikilinks == null) return;

			let links: fileLinks = new Map<string, string>();

		    // Parse display text if one extists else use link
			for (const wikilink of wikilinks) {
				const pipeIdx = wikilink.indexOf("|")
				if (pipeIdx == -1) {
					links.set(wikilink.slice(2, -2), wikilink);
				} else {
					links.set(wikilink.slice(pipeIdx + 1, -2), wikilink);
				}
			}

			// Clear cache in a bad way
			if (this.files.size >= 50) this.files.clear();

			this.files.set(file.path, links);
		}
	}

	async onFileModified(editor: Editor, info: MarkdownView | MarkdownFileInfo) {
		const file = info.file;
		if (file == null) return;

		let links =	this.files.get(file.path);
		if (links == undefined) return;

		const cursor = editor.getCursor();
		const newChar = editor.getLine(cursor.line).charAt(cursor.ch - 1);
		if (newChar != " " && newChar != "") return;

		// If cursor is on column zero a new line was added
		const changedLineNumber = cursor.ch == 0 ? cursor.line - 1 : cursor.line;
		const changedLine = editor.getLine(changedLineNumber);

		const words = changedLine.split(" ");
		let changedWord = false;
		for (const [idx, word] of words.entries()) {
			const link = links.get(word);
			if (link == undefined) continue;
			words[idx] = link;
			changedWord = true;
		}
		if (!changedWord) return;

		// Update line
		editor.setLine(changedLineNumber, words.join(" "));
	}
}
