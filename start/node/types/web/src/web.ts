// The component `starter-type`: pages for people. The door in front has let them in already, so a page is for anybody who gets here.
import { readFileSync } from 'node:fs'
import { app } from './platform/app.ts'
import { html } from './platform/page.ts'
import { serve } from './platform/serve.ts'

const style = readFileSync(`${import.meta.dirname}/style.css`, 'utf8')

const home = () => html`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width">
    <title>${app.name}</title>
    <link rel="stylesheet" href="/style.css">
  </head>
  <body>
    <main>
      <h1>${app.name}</h1>
      <p>${app.purpose}</p>
    </main>
  </body>
</html>`

export const start = () => serve({
  'GET /': { action: 'anybody', answer: () => ({ page: home().text }) },
  'GET /style.css': { action: 'anybody', answer: () => ({ page: style, headers: { 'content-type': 'text/css; charset=utf-8' } }) }
})
