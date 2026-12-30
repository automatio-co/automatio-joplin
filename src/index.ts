import joplin from 'api';
import { MenuItemLocation, SettingItemType, ToastType } from 'api/types';
import {
	AutomatioApi, Host, KEYS_URL, LONGEST_TEXT, TaskKeeper, WaitingTask,
	messageOf, newTask, researchGoal, textGoal, toWebAddress, workingText,
} from './core';

const tell = async (message: string, type = ToastType.Info) => {
	await joplin.views.dialogs.showToast({ message, duration: 8_000, type });
};

const api = new AutomatioApi(async () => String((await joplin.settings.values('apiKey')).apiKey ?? ''));

const lineOf = (task: WaitingTask) => `*${workingText(task)}* <!-- automatio:${task.requestId} -->`;

/** The body as the user sees it now: a note that is open may hold words that are not saved yet. */
async function readBody(noteId: string): Promise<string | undefined> {
	try {
		return (await joplin.data.get(['notes', noteId], { fields: ['body', 'deleted_time'] })).body;
	} catch {
		return undefined;
	}
}

async function writeBody(noteId: string, body: string): Promise<void> {
	const open = await joplin.workspace.selectedNote();
	if (open?.id === noteId) await joplin.commands.execute('editor.setText', body);
	await joplin.data.put(['notes', noteId], null, { body });
}

async function createNote(title: string, body: string, parentId?: string): Promise<string> {
	const folder = parentId ?? (await joplin.workspace.selectedFolder())?.id;
	const note = await joplin.data.post(['notes'], null, { title, body, ...(folder ? { parent_id: folder } : {}) });
	return note.id;
}

const host: Host = {
	async load() {
		try {
			return JSON.parse(String((await joplin.settings.values('waitingTasks')).waitingTasks || '[]'));
		} catch {
			return [];
		}
	},
	save: (tasks) => joplin.settings.setValue('waitingTasks', JSON.stringify(tasks)),
	async deliver(task, text) {
		const body = await readBody(task.place);
		const lines = body?.split('\n') ?? [];
		const line = lines.findIndex((other) => other.includes(`automatio:${task.requestId}`));
		if (line >= 0) {
			lines[line] = text;
			const next = lines.join('\n');
			await writeBody(task.place, text ? next : next.trimEnd());
		} else if (text) {
			// The line or the note is gone: a result that was paid for goes in a new note.
			await createNote(task.title, text);
		}
	},
	tell,
};

const tasks = new TaskKeeper(api, host);

const escapeHtml = (text: string) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let dialog: string | undefined;

/** Asks for one text. Answers undefined when the user cancels. */
async function ask(options: { title: string; note?: string; placeholder: string; button: string; value?: string; isShort?: boolean }) {
	dialog ??= await joplin.views.dialogs.create('automatio-ask');
	const { title, note, placeholder, button, value = '', isShort } = options;
	const attributes = `name="text" placeholder="${escapeHtml(placeholder)}" autofocus`;
	await joplin.views.dialogs.setHtml(dialog, `
		<style>
			form { width: 32em; max-width: 90vw; }
			h3 { margin-top: 0; }
			input, textarea { width: 100%; box-sizing: border-box; padding: 0.5em; font: inherit; }
		</style>
		<form name="ask">
			<h3>${escapeHtml(title)}</h3>
			${note ? `<p>${escapeHtml(note)}</p>` : ''}
			${isShort
		? `<input type="text" ${attributes} value="${escapeHtml(value)}">`
		: `<textarea rows="5" ${attributes}>${escapeHtml(value)}</textarea>`}
		</form>`);
	await joplin.views.dialogs.setButtons(dialog, [{ id: 'ok', title: button }, { id: 'cancel' }]);
	const answer = await joplin.views.dialogs.open(dialog);
	const text = String(answer.formData?.ask?.text ?? '').trim();
	return answer.id === 'ok' && text ? text : undefined;
}

async function hasKey(): Promise<boolean> {
	if (String((await joplin.settings.values('apiKey')).apiKey ?? '').trim()) return true;
	await tell('Add your API key in the Automatio settings first.', ToastType.Error);
	return false;
}

const selectedText = async () => String((await joplin.commands.execute('selectedText')) ?? '').trim();

async function startInNote(noteId: string, typed: string, goal: string): Promise<void> {
	if (goal.length > LONGEST_TEXT + 1_000) {
		await tell(`This is too long: at most ${LONGEST_TEXT} characters fit in one task.`, ToastType.Error);
		return;
	}
	const task = newTask(typed, goal, noteId);
	const body = (await readBody(noteId)) ?? '';
	await writeBody(noteId, `${body.trimEnd()}${body.trim() ? '\n\n' : ''}${lineOf(task)}\n`);
	await tasks.add(task);
}

async function research(isNewNote: boolean): Promise<void> {
	if (!(await hasKey())) return;
	const note = isNewNote ? undefined : await joplin.workspace.selectedNote();
	const question = await ask({
		title: note ? 'Research into this note' : 'Research into a new note',
		placeholder: 'Which heat pumps still work well at -25 °C?',
		button: 'Research',
		value: note ? await selectedText() : '',
	});
	if (!question) return;
	await startInNote(note?.id ?? (await createNote(question.split('\n')[0].slice(0, 120), '')), question, researchGoal(question));
}

async function runWithSelection(): Promise<void> {
	if (!(await hasKey())) return;
	const note = await joplin.workspace.selectedNote();
	const text = await selectedText();
	if (!note || !text) return tell('Select some text in a note first.');
	const instructions = await ask({
		title: 'Run a task with the selected text',
		note: `The selected text (${text.length} characters) is sent to Automatio with your instructions.`,
		placeholder: 'Check every price in this list and make a table with links',
		button: 'Run task',
	});
	if (instructions) await startInNote(note.id, instructions, textGoal(instructions, text));
}

async function readPage(): Promise<void> {
	if (!(await hasKey())) return;
	const selection = await selectedText().catch(() => '');
	const typed = await ask({
		title: 'Read a web page into a new note',
		placeholder: 'https://example.com/article',
		button: 'Read page',
		value: toWebAddress(selection) ? selection : '',
		isShort: true,
	});
	if (!typed) return;
	const url = toWebAddress(typed);
	if (!url) return tell('Enter a web address, for example example.com/article.', ToastType.Error);
	await tell('Reading the page');
	const page = await api.readPage(url);
	const noteId = await createNote(page.title?.trim() || new URL(url).hostname, `${page.content.trim()}\n`);
	await joplin.data.put(['notes', noteId], null, { source_url: url });
	await joplin.commands.execute('openNote', noteId);
}

async function testKey(): Promise<void> {
	if (!(await hasKey())) return;
	await api.testKey();
	await tell('The key works.', ToastType.Success);
}

joplin.plugins.register({
	onStart: async () => {
		await joplin.settings.registerSection('automatio', { label: 'Automatio', iconName: 'fas fa-robot' });
		await joplin.settings.registerSettings({
			apiKey: {
				section: 'automatio',
				type: SettingItemType.String,
				value: '',
				public: true,
				secure: true,
				label: 'API key',
				description: `Make a key at ${KEYS_URL}, with agent runs ticked for tasks and data tools ticked for reading pages.`,
			},
			waitingTasks: { section: 'automatio', type: SettingItemType.String, value: '[]', public: false, label: 'Waiting tasks' },
		});

		const commands: [string, string, () => Promise<void>][] = [
			['automatioResearchHere', 'Research a question into this note', () => research(false)],
			['automatioResearchNew', 'Research a question into a new note', () => research(true)],
			['automatioReadPage', 'Read a web page into a new note', readPage],
			['automatioRunWithSelection', 'Run a task with the selected text', runWithSelection],
			['automatioTestKey', 'Test the API key', testKey],
		];
		for (const [name, label, run] of commands) {
			await joplin.commands.register({
				name,
				label: `Automatio: ${label}`,
				execute: async () => {
					try {
						await run();
					} catch (error) {
						await tell(messageOf(error), ToastType.Error);
					}
				},
			});
		}
		await joplin.views.menus.create('automatioMenu', 'Automatio', commands.map(([commandName]) => ({ commandName })), MenuItemLocation.Tools);
		await joplin.views.menuItems.create('automatioSelection', 'automatioRunWithSelection', MenuItemLocation.EditorContextMenu);
		await tasks.resume();
	},
});
