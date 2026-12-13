## Game artwork

Follow the **Adding game artwork** section in README.md when creating or changing visuals in the shipped game. Use the shared display grid for authored and generated art. Add a new screen or drawing path to the browser regression scenario, and run both game checks before delivery (`node --test tests/*.test.mjs` and `python3 tools/check-pixel-grid.py`).

## Design explorations

Keep prototypes, review pages, comparison screenshots, and their dedicated assets and tools under `design/`. They may experiment with rendering, palettes and layout. Review the change in its intended viewport. The game pixel-grid rules and checks do not apply to design-only work. Use `design/checks.html` for optional preview checks when useful.

Keep the dependency one-way. Previews can use game resources. The shipped game and its required tests must work without `design/`. When promoting a design into the game, move its runtime dependencies into the game directories, register shipped artwork, and test the production drawing path.

For design-only publication, keep the change confined to `design/`. GitHub reports the required status after checking the changed paths. Mixed changes run the full game suite.
