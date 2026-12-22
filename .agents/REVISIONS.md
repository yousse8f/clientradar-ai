# Project design skills

| Skill | Upstream snapshot | License |
|---|---|---|
| ui-ux-pro-max | [nextlevelbuilder 80b938ed4c823726fc5bc43bd69fb4c2e7b5ef14](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/80b938ed4c823726fc5bc43bd69fb4c2e7b5ef14/.claude/skills/ui-ux-pro-max) | MIT, included from repository root |
| frontend-design | [Anthropic c82f95bc9d46711013adb11f692bcd915f559ce0](https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design) | Apache 2.0, included |
| Impeccable | [pbakaus 863e10a921be9122f24ed11539c09cc093e3e1b6](https://github.com/pbakaus/impeccable/tree/863e10a921be9122f24ed11539c09cc093e3e1b6/plugin/skills/impeccable) | [Apache 2.0](https://github.com/pbakaus/impeccable/blob/863e10a921be9122f24ed11539c09cc093e3e1b6/LICENSE), reference only |

Installed from pinned sparse checkouts with the Codex installer copy helper. The Codex platform template specifies .agents/skills/ui-ux-pro-max. The upstream ready-made SKILL.md, references and local rule search work there with relative paths. The upstream CLI installs via Node dependencies and release downloads. It was not run. The Python rule search uses the standard library, reads static rule files and can optionally write previews and design systems. Use read-only queries. Anthropic's skill is prose with no scripts. Retain copyright and license texts when copying. Do not imply endorsement or rights to third-party branding.

Read both skill instructions explicitly for the initial session. Automatic discovery is expected on the next turn or fresh Codex session. Restart if the catalog is stale. Manual reading works immediately.

Additional local review modules (documentation only, no runtime dependencies)
- Impeccable at the revision above uses its critique and craft references locally. External engine scripts are excluded.
- https://github.com/emilkowalski/skills at 82d613b20ae1ef6e8c1951232d8f8edabf784f95, MIT, skills/review-animations for motion review.
- https://github.com/Dammyjay93/interface-design at 2f9be3206855bcb2d1d0af262c8bae25cba6658d, MIT, .claude/skills/interface-design for component organization.
