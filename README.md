# golden-paths

The roads: starter code, component types, and three paths with a promise each.

Start an app, ship a change, connect a partner. Each path says what it promises, how to undo it, and how it fails.

| Folder | What is in it | Who reads it |
|---|---|---|
| `types/` | what stands behind the words `api`, `web`, `worker`, `job`, `custom`, `database`, `topic` and `files` of an `app.yaml`, one file for each version | the cell maker of `pave` |
| `versions.yaml` | which version of each type an app gets. It follows the shared build that its `ci.yml` names | Pave |
| `practice/` | three small apps that we practise on: `practice-app` misbehaves when a setting says so, `practice-caller` calls it all day, `practice-partner` plays another company | the night run, and whoever tries the clusters |

**Try it:** `npm ci && npm test`, with Node 26. No cluster is needed.

**Practice by hand.** `practice/cells/` holds cell files for the first proof. Put in the digest of your own image. Then change `VERSION` for the next version, or add `FAIL: 4` and see how it goes back.

**Start with the spec.** [Why and what](openspec/changes/pave-the-paths/proposal.md), [how](openspec/changes/pave-the-paths/design.md), [what is done and what is not](openspec/changes/pave-the-paths/tasks.md). It was written first, and it is what we build against.

This repository belongs to Platform. It is one of several that make up [Paved Roads](https://github.com/pavedroads), a small and complete example of a developer platform. Licence: [MIT](LICENSE).
