# Automatio for Joplin

[Automatio](https://automatio.ai) is an AI agent for automation, coding and research. You describe a job in plain words; the agent opens a browser, does research, writes and runs code, and brings back the finished result. This plugin puts that result in your Joplin notes.

![A finished answer with its sources in a note](https://raw.githubusercontent.com/automatio-co/automatio-joplin/main/assets/result.png)

## What you need

- **An Automatio account.** It is free and starts with 1,000 credits, with no card.
- **Full use needs payment.** Tasks and page reading use credits. When the free ones are used up, paid plans start at $18 a month ([pricing](https://automatio.ai/pricing)).
- Joplin 3.2 or newer, on a computer.

## Set up

1. In Joplin, open **Options, Plugins**, search for **Automatio** and install it.
2. Sign in at [automatio.ai](https://automatio.ai) and open [Integrations, API Keys](https://automatio.ai/integrations?tab=api-keys).
3. Press **Generate Key**. Tick **Agent runs** for tasks and **Data tools** for reading pages, and copy the key.
4. In Joplin, open **Options, Automatio** and paste the key. **Tools, Automatio, Test the API key** tells you whether it works.

To limit what the plugin can spend, set **Max credits per job** and a **Spend budget** on the key.

## Commands

They are in the menu **Tools, Automatio** and in the command palette.

| Command | What it does |
| --- | --- |
| Research a question into this note | Adds an answer with links to its sources at the end of the open note. Selected text becomes the question. |
| Research a question into a new note | The same, in a note of its own. |
| Read a web page into a new note | Saves the main text of a page as Markdown, with its address as the note's URL. |
| Run a task with the selected text | Sends the selected text with your instructions, for example "Make a table of these". The result goes at the end of the note, and your text stays as it is. |

![The question window](https://raw.githubusercontent.com/automatio-co/automatio-joplin/main/assets/question.png)

A task takes from ten seconds to many minutes. Until it is done, one line stands in the note, and the result takes its place. You can close Joplin: the agent works in the cloud, and the result arrives when Joplin is open again. If you delete the line, the result goes in a new note. To stop a task, open it in Automatio.

## What the plugin sends, and where

- It talks to one service, `https://automatio.ai`, and only when you use a command or have a task that is still working. It sends your API key with what you typed: a question, a web address, or your instructions with the text you selected. It never sends other notes.
- Automatio keeps your tasks and their results in your account, as described in the [privacy policy](https://automatio.ai/privacy). [Terms](https://automatio.ai/terms-of-service).
- Your key is a secure setting: Joplin keeps it in the system keychain where there is one.
- The plugin collects no usage data.

## Help

Write to [support@automatio.ai](mailto:support@automatio.ai) or open an issue here. The API is described at [automatio.ai/api-docs](https://automatio.ai/api-docs).

## Development

```
npm install
npm test
```

`npm install` also builds the plugin into `publish/`. Tested in Joplin 3.7.27 on Linux with real tasks; not tested on phones.
