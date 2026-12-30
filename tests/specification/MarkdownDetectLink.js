import { finished } from "node:stream/promises";
import test from "ava";
import { MarkdownParser } from "../../source/markdown/MarkdownParserNode.js";
import { concatAsStream } from "../../source/concatAsStream.js";

test(`auto detect link`, async t => {
    const markdownParser = new MarkdownParser();
    const linkTarget = `https://gitlab.com/GrosSacASac/blog-engine-z/`;
    concatAsStream([`${linkTarget}`]).pipe(markdownParser);

    let forceBuffer = ``;
    markdownParser.on(`data`, (x) => {
        forceBuffer = `${forceBuffer}${x}`;
    });
    await finished(markdownParser);
    // t.is(forceBuffer, (`<a href="${linkTarget}">${linkText}</a>`));
    t.is(forceBuffer, `<p><a href="${linkTarget}">${linkTarget}</a></p>`);
});

test(`auto detect link that could be falsely handled as md`, async t => {
    const markdownParser = new MarkdownParser();
    const linkTarget = `https://gitlab.com/_notmd_`;
    concatAsStream([`${linkTarget}`]).pipe(markdownParser);

    let forceBuffer = ``;
    markdownParser.on(`data`, (x) => {
        forceBuffer = `${forceBuffer}${x}`;
    });
    await finished(markdownParser);
    // t.is(forceBuffer, (`<a href="${linkTarget}">${linkText}</a>`));
    t.is(forceBuffer, `<p><a href="${linkTarget}">${linkTarget}</a></p>`);
});

const parse = async (chunks, options) => {
    const markdownParser = new MarkdownParser(options);
    concatAsStream(chunks).pipe(markdownParser);
    let html = ``;
    markdownParser.on(`data`, chunk => {
        html += chunk;
    });
    await finished(markdownParser);
    return html;
};

test(`auto detect links in a list followed by a paragraph`, async t => {
    const first = `https://example.org/first`;
    const last = `https://example.org/last_with_underscores`;
    const input = `## Sources\n\n - ${first}\n - ${last}\n\nNext paragraph`;
    const firstItem = `<li><a href="${first}">${first}</a></li>`;
    const lastItem = `<li><a href="${last}">${last}</a></li>`;
    const expected = `<h2>Sources</h2><ul>${firstItem}${lastItem}</ul><p>Next paragraph</p>`;
    const splitAt = input.indexOf(`.org`);
    t.is(await parse([input]), expected);
    t.is(await parse([input.slice(0, splitAt), input.slice(splitAt)]), expected);
});

test(`auto detect a list link split across chunks at the end of the stream`, async t => {
    const chunks = [`1. [Docs](https://example.org/)\r\n2. https://example.org/`, `?a=1&b=2`];
    const html = await parse(chunks, { linkAttributeString: `rel="nofollow"` });
    const url = `https://example.org/?a=1&amp;b=2`;
    const docs = `<li><a href="https://example.org/" rel="nofollow">Docs</a></li>`;
    const link = `<li><a href="${url}" rel="nofollow">${url}</a></li>`;
    t.is(html, `<ol>${docs}${link}</ol>`);
});

test(`respect linkHrefHook for a standalone list URL`, async t => {
    const url = `https://example.org/path`;
    const html = await parse([`- ${url}\n\n`], {
        linkHrefHook: () => {
            return `#`;
        },
    });
    t.is(html, `<ul><li><a href="#">${url}</a></li></ul>`);
});

test(`keep emphasis after a link with a matching URL prefix`, async t => {
    const input = `[API](https://example.org/v1/*/users) *See https://example.org/v1/*`;
    const expected = `<a href="https://example.org/v1/*/users">API</a> <em>See https://example.org/v1/</em>`;
    t.is(await parse([input]), `<p>${expected}</p>`);
    t.is(await parse([`- ${input}`]), `<ul><li>${expected}</li></ul>`);
});

test(`distinguish split list markers from other Markdown`, async t => {
    t.is(await parse([`*`, `x`, `yz*`]), `<p><em>xyz</em></p>`);
    t.is(await parse([`\n`, `# `, `*i*`]), `<h1><em>i</em></h1>`);
    t.is(await parse([`\n`, `>`, ` quote`]), `<blockquote><p>quote</p></blockquote>`);
    t.is(await parse([`\n`, `--`, `-`]), `<hr>`);
    const url = `https://example.org/`;
    t.is(await parse([`*`, ` `, url]), `<ul><li><a href="${url}">${url}</a></li></ul>`);
});
