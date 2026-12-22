# ClientRadar interface

The current local redesign is specified in [ClientRadar AI design system](docs/design-review/DESIGN_SYSTEM.md). The notes below describe the production baseline used for comparison.

ClientRadar helps independent professionals evaluate international work using evidence from their own projects. The signature is a globe with plotted routes at sign-in and a circular view of matching decisions inside the workspace. The overview leads with the distribution of real outcomes and the next decision. The old full-width banner and repeated metric boxes obscured that decision.

```
Desktop                              Narrow
Rail | Location   Search   Actions   Menu   Location   Actions
     | Title              Primary    Title and primary action
     | Pipeline    | Recent jobs     Pipeline
     | Records     | Usage           Jobs, records, usage
```

- Use Manrope Variable for Latin and IBM Plex Sans Arabic for Arabic. Self-host the fonts. Start-align to reading direction. Mirror layout and arrows in RTL, preserve numbers, email, code and chart geometry.
- Use ink #18223b, paper #ffffff, canvas #f5f7fb, ocean #2254ce, lagoon #08786c and signal #b55a16. Reserve red for errors and destructive actions. Pair each status color with a label.
- Text steps are 12, 14, 16, 20, 26 and 34 px. Use weights 400, 500, 600 and 700. Use tabular numerals for counts, sentence case for actions and 1.5 leading for prose. Keep body lines below 80 characters.
- Space on a 4 px grid. Leave at least 8 px between controls and target 44 px for touch. Use 6 px control corners, 12 px panels and a restrained shadow for floating surfaces. Use Lucide at 16–20 px with accessible names on standalone controls.
- At 900 px switch to a modal drawer. Below 700 px prioritize icon actions and stack forms. Above 1240 px use two unequal columns when content benefits. Limit the main reading width on large screens. Keep tables scrollable in their own regions.
- Use 150 ms press feedback, 240 ms menu and tab changes and 400 ms chart entrance. Respect device and account motion preferences. Use native dialogs for focus containment and Escape. Never encode status in motion alone.
- Empty data must offer a relevant next step. Show attribution, measured counts, missing evidence and quota limits. No example data in the deployed interface. Never render secrets or diagnostic payloads.
