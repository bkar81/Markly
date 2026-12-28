/* Markly static data: themes, templates, cheat sheet, welcome document. (c) BYK. All Rights Reserved. */
window.MarklyData = (function () {
  const themes = [
    { id: 'github', name: 'GitHub', bg: '#ffffff', fg: '#1f2328', dark: false },
    { id: 'github-dark', name: 'GitHub Dark', bg: '#0d1117', fg: '#e6edf3', dark: true },
    { id: 'clean', name: 'Clean', bg: '#ffffff', fg: '#37352f', dark: false },
    { id: 'academic', name: 'Academic', bg: '#ffffff', fg: '#222222', dark: false },
    { id: 'sepia', name: 'Sepia', bg: '#f8f1e3', fg: '#4b3b2a', dark: false },
    { id: 'solarized-light', name: 'Solarized Light', bg: '#fdf6e3', fg: '#586e75', dark: false },
    { id: 'solarized-dark', name: 'Solarized Dark', bg: '#002b36', fg: '#93a1a1', dark: true },
    { id: 'dracula', name: 'Dracula', bg: '#282a36', fg: '#f8f8f2', dark: true },
    { id: 'nord', name: 'Nord', bg: '#2e3440', fg: '#d8dee9', dark: true }
  ];
  const codeThemes = [
    ['auto', 'Match preview theme'], ['github', 'GitHub'], ['github-dark', 'GitHub Dark'], ['atom-one-light', 'Atom One Light'],
    ['atom-one-dark', 'Atom One Dark'], ['vs', 'Visual Studio'], ['vs2015', 'VS 2015 Dark'], ['monokai', 'Monokai'],
    ['nord', 'Nord'], ['tokyo-night-dark', 'Tokyo Night'], ['stackoverflow-light', 'Stack Overflow']
  ];
  const fonts = {
    sans: ['Inter', 'Roboto', 'Open Sans', 'Lato', 'Nunito', 'Poppins', 'Montserrat', 'IBM Plex Sans', 'Atkinson Hyperlegible', 'Noto Sans Tamil', 'Comic Neue', 'Caveat'],
    serif: ['Merriweather', 'Lora', 'Source Serif 4', 'Playfair Display', 'Noto Serif', 'PT Serif', 'EB Garamond'],
    mono: ['JetBrains Mono', 'Fira Code', 'Source Code Pro', 'IBM Plex Mono'],
    system: ['System UI', 'Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Segoe UI', 'Calibri', 'Cambria', 'Georgia', 'Times New Roman', 'Garamond', 'Courier New', 'Consolas', 'Menlo', 'Monaco', 'Roboto Mono', 'Nirmala UI', 'Latha']
  };

  const today = () => new Date().toISOString().slice(0, 10);
  const templates = [
    { id: 'blank', name: 'Blank', desc: 'Empty document', body: () => '' },
    { id: 'readme', name: 'README', desc: 'Project readme with install and usage', body: () => `# Project name

Short one-line description of what this project does.

![Status](https://img.shields.io/badge/status-active-brightgreen)

## Features

- Feature one
- Feature two
- Feature three

## Installation

\`\`\`bash
git clone https://github.com/you/project.git
cd project
\`\`\`

## Usage

\`\`\`js
import { start } from './project.js';
start();
\`\`\`

## Configuration

| Option | Default | Description |
| ------ | ------- | ----------- |
| \`port\` | \`8080\` | Port to listen on |
| \`debug\` | \`false\` | Show extra logs |

## Roadmap

- [x] First release
- [ ] Next feature

## Licence

All Rights Reserved.
` },
    { id: 'meeting', name: 'Meeting notes', desc: 'Agenda, decisions and action items', body: () => `# Meeting notes: Topic

**Date:** ${today()}
**Attendees:** Name 1, Name 2
**Facilitator:** Name

## Agenda

1. Item one
2. Item two

## Discussion

- Point raised
- Point raised

## Decisions

> [!IMPORTANT]
> Decision made and why.

## Action items

- [ ] Task (owner, due date)
- [ ] Task (owner, due date)

## Next meeting

Date and time.
` },
    { id: 'docs', name: 'Documentation', desc: 'Technical document with contents', body: () => `# Document title

[TOC]

## Overview

What this covers and who it is for.

## Concepts

### Term one
Definition
: Explain the term here.

## Steps

1. Do this first.
2. Then this.
   \`\`\`sql
   SELECT * FROM table WHERE id = 1;
   \`\`\`
3. Finally check the result.

::: tip
A helpful tip for the reader.
:::

## Flow

\`\`\`mermaid
flowchart LR
  A[Start] --> B{Check}
  B -->|Yes| C[Done]
  B -->|No| D[Fix] --> B
\`\`\`

## FAQ

<details><summary>Question?</summary>

Answer.

</details>
` },
    { id: 'api', name: 'API reference', desc: 'Endpoints with request and response', body: () => `# API reference

## Authentication

Send the token in the \`Authorization\` header.

## Endpoints

### \`GET /items\`

Returns a list of items.

| Parameter | Type | Required | Description |
| --- | --- | :---: | --- |
| \`limit\` | number | No | Max items |
| \`page\` | number | No | Page number |

**Response**

\`\`\`json
{ "items": [ { "id": 1, "name": "First" } ], "total": 1 }
\`\`\`

### \`POST /items\`

Creates an item.
` },
    { id: 'blog', name: 'Blog post', desc: 'Article with front matter', body: () => `---
title: Post title
date: ${today()}
tags: [markdown, notes]
---

# Post title

*A short teaser sentence.*

Introduction paragraph.

## Main point

Body text with **bold**, *italic* and a [link](https://example.com).

> A quote that supports the point.

## Conclusion

Wrap up.
` },
    { id: 'report', name: 'Report', desc: 'Summary, findings and figures', body: () => `# Report title

**Prepared by:** Name · **Date:** ${today()}

## Summary

Key message in two or three sentences.

## Findings

| Metric | Last period | This period | Change |
| --- | ---: | ---: | ---: |
| Revenue | 120 | 135 | +12.5% |
| Cost | 80 | 82 | +2.5% |

\`\`\`mermaid
pie title Share
  "A" : 45
  "B" : 30
  "C" : 25
\`\`\`

## Recommendations

1. First recommendation.
2. Second recommendation.

\\pagebreak

## Appendix

Supporting details.
` },
    { id: 'todo', name: 'To-do list', desc: 'Checklist grouped by priority', body: () => `# To-do

## Today
- [ ] Task
- [ ] Task

## This week
- [ ] Task

## Done
- [x] Finished task
` },
    { id: 'changelog', name: 'Changelog', desc: 'Versions with added, changed, fixed', body: () => `# Changelog

## [1.1.0] - ${today()}
### Added
- New feature.
### Changed
- Improvement.
### Fixed
- Bug fix.

## [1.0.0]
- First release.
` },
    { id: 'math', name: 'Math notes', desc: 'Formulas with KaTeX', body: () => `# Math notes

Inline: the area of a circle is $A = \\pi r^2$.

Display:

$$
\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}
$$

Matrix:

$$
A = \\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}
$$

Chemistry: $\\ce{2H2 + O2 -> 2H2O}$
` },
    { id: 'slides', name: 'Slides outline', desc: 'Split by --- for PowerPoint export', body: () => `# Presentation title
Subtitle or your name

---

## First slide
- Point one
- Point two

---

## Second slide
| A | B |
|---|---|
| 1 | 2 |

---

## Thank you
Questions?
` }
  ];

  const cheat = [
    ['# Heading 1\n## Heading 2', 'Headings (up to ######)'],
    ['**bold**  *italic*  ~~strike~~', 'Emphasis'],
    ['==highlight==  ++inserted++', 'Highlight and inserted text'],
    ['H~2~O   x^2^', 'Subscript and superscript'],
    ['`inline code`', 'Inline code'],
    ['```js\nconsole.log("hi");\n```', 'Code block with language'],
    ['[Link text](https://example.com)', 'Link'],
    ['![Alt text](image.png)', 'Image'],
    ['- Item\n- Item', 'Bullet list'],
    ['1. First\n2. Second', 'Numbered list'],
    ['- [ ] To do\n- [x] Done', 'Task list (tick in preview)'],
    ['> Quote', 'Blockquote'],
    ['> [!NOTE]\n> Useful information', 'Alert (NOTE, TIP, IMPORTANT, WARNING, CAUTION)'],
    ['::: warning\nCareful!\n:::', 'Admonition box (note, tip, info, warning, danger)'],
    ['| A | B |\n|---|:-:|\n| 1 | 2 |', 'Table (colon sets alignment)'],
    ['---', 'Horizontal rule (also splits slides)'],
    ['Text[^1]\n\n[^1]: The footnote.', 'Footnote'],
    ['Term\n: Definition', 'Definition list'],
    ['*[HTML]: HyperText Markup Language', 'Abbreviation'],
    ['$E = mc^2$', 'Inline maths (KaTeX)'],
    ['$$\n\\frac{a}{b}\n$$', 'Display maths'],
    ['```mermaid\ngraph TD\n  A --> B\n```', 'Mermaid diagram'],
    ['```markmap\n# Root\n## Branch\n### Leaf\n```', 'Mind map'],
    ['[TOC]', 'Table of contents'],
    ['\\pagebreak', 'Page break for PDF and print'],
    [':smile: :rocket:', 'Emoji shortcodes'],
    ['<kbd>Ctrl</kbd>+<kbd>S</kbd>', 'Keyboard keys'],
    ['<details><summary>More</summary>\n\nHidden text\n\n</details>', 'Collapsible section']
  ];

  const welcome = `# Welcome to Markly

Markly is an **offline** Markdown editor with a live preview. Everything stays on your device and works without internet.

[TOC]

## Writing

Type on the left and see the result on the right. On a phone, switch between **Edit** and **Preview** at the top.

- **Bold**, *italic*, ~~strike~~, ==highlight==, H~2~O, x^2^
- [Links](https://example.com) and \`inline code\`
- Emoji :sparkles: :rocket:

### Task list

- [x] Write some Markdown
- [ ] Tick this box in the preview
- [ ] Export to PDF or Word

### Table

| Feature | Offline | Notes |
| :--- | :---: | ---: |
| Live preview | ✅ | Instant |
| Export | ✅ | MD, HTML, PDF, PNG, Word, PowerPoint, Excel, LaTeX |
| Import | ✅ | PDF, Word, Excel, CSV, HTML, EPUB |

## Code

\`\`\`python
def greet(name):
    return f"Hello, {name}!"

print(greet("Markly"))
\`\`\`

## Maths

Inline $a^2 + b^2 = c^2$ and display:

$$
\\sum_{k=1}^{n} k = \\frac{n(n+1)}{2}
$$

## Diagram

\`\`\`mermaid
flowchart LR
  Write --> Preview --> Export
  Export --> PDF & Word & HTML
\`\`\`

## Mind map

\`\`\`markmap
# Markly
## Write
### Toolbar
### Emoji
## View
### Themes
### Compare
## Share
### Export
### Link
\`\`\`

> [!TIP]
> Open the menu (☰) for templates, import, export, compare and settings.

Footnotes work too.[^1]

[^1]: This is a footnote.
`;

  return { themes, codeThemes, fonts, templates, cheat, welcome, version: '1.0.0' };
})();
