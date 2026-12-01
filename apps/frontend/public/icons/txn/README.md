# Transaction type icons

From Microsoft's [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (3D style),
**MIT licensed** (see `LICENSE` in this folder), so they're committed with the app.
The 256px originals were downscaled to 96px (they display at 28px, so they stay sharp on 2x/3x screens).

| File               | Fluent emoji        | Shown for                          |
|--------------------|---------------------|------------------------------------|
| transfer.png       | Left-right arrow    | Transfers between wallets          |
| savings.png        | Bank                | Savings transfers / savings spend  |
| income.png         | Money bag           | Income                             |
| expense.png        | Money with wings    | Expenses                           |
| uncategorized.png  | Red question mark   | Transactions pending a category    |

To swap one: grab `assets/<Name>/3D/<name>_3d.png` from the repo, resize to 96×96 and save
it under the same filename. Any missing file falls back to a built-in SVG glyph.
