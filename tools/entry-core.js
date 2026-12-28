// Core bundle for Markly: Markdown engine, editor, sanitizer and small helpers.
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import { full as emoji } from 'markdown-it-emoji';
import footnote from 'markdown-it-footnote';
import sub from 'markdown-it-sub';
import sup from 'markdown-it-sup';
import mark from 'markdown-it-mark';
import deflist from 'markdown-it-deflist';
import abbr from 'markdown-it-abbr';
import ins from 'markdown-it-ins';
import container from 'markdown-it-container';
import anchor from 'markdown-it-anchor';
import hljs from 'highlight.js/lib/common';
import DOMPurify from 'dompurify';
import LZString from 'lz-string';
import * as Diff from 'diff';
import TurndownService from 'turndown';
import { gfm as turndownGfm } from 'turndown-plugin-gfm';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, placeholder } from '@codemirror/view';
import { EditorState, Compartment, EditorSelection } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, undo, redo, indentWithTab } from '@codemirror/commands';
import { search, searchKeymap, openSearchPanel, closeSearchPanel, highlightSelectionMatches } from '@codemirror/search';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { tags } from '@lezer/highlight';

window.MK = {
  MarkdownIt, plugins: { taskLists, emoji, footnote, sub, sup, mark, deflist, abbr, ins, container, anchor },
  hljs, DOMPurify, LZString, Diff, TurndownService, turndownGfm,
  cm: { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, placeholder,
        EditorState, Compartment, EditorSelection, defaultKeymap, history, historyKeymap, undo, redo, indentWithTab,
        search, searchKeymap, openSearchPanel, closeSearchPanel, highlightSelectionMatches, markdown, markdownLanguage,
        syntaxHighlighting, HighlightStyle, bracketMatching, indentOnInput, closeBrackets, closeBracketsKeymap, tags }
};
