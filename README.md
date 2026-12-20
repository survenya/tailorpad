# TailorPad

A touch-first order book for a tailoring shop, made for iPad (A16, 10.9") in Safari. There's no app store and no build step. It works offline once opened, and all data stays on the iPad.

## What it does (iteration 1)

- **New order in 3 steps:** customer phone → dresses with sizes and design → delivery date and advance.
  - Old customers are recognised by phone number. One number = one family, and each member's sizes are saved per dress type.
  - Sizes are entered on a big number keypad with ¼ ½ ¾ keys and "same as last time".
  - The size can come from measurements, or from an old dress the customer gave (reminds you to return it).
  - Style chips (neck, sleeve, lining, aari…), an Apple Pencil sketch pad with front/back templates, and reference photos (e.g. saved from WhatsApp).
- **Bills:** WhatsApp text, bill picture with a UPI QR for the balance, or print 2 copies (customer and shop/worker).
- **Payments:** UPI QR for any amount (advance, part, balance), plus cash. The owner confirms each payment by hand.
- **Order flow:** At shop → With worker (job card + designs shared to the worker) → Ready (which shelf it's on) → Delivered.
- **Today screen:** late orders, due today/tomorrow, not given to worker, worker late, ready but not collected, balance pending. One tap sends the list to the owner's WhatsApp.
- **Settings:** shop details, UPI ID, workers, shelves, usual prices, bill footer note, backup/restore, sample data.

## Run it on a computer

```
python -m http.server 8765
```
Open http://localhost:8765. Use **Settings → Load sample data** to try it.

## Put it on the iPad

It needs to be served over **https** for offline mode and Home Screen install. The easiest free option is GitHub Pages:

1. Push this folder to a GitHub repo.
2. Repo → Settings → Pages → Deploy from branch → `main` / root.
3. On the iPad, open the Pages URL in Safari → Share → **Add to Home Screen**.

After changing any file, bump `VERSION` in `sw.js` so iPads pick up the update.

## Important limits of v1

- Data lives only on that one iPad. **Make a backup weekly** (Settings → Make backup file).
- WhatsApp messages open WhatsApp with the text filled in, and the owner taps Send. Fully automatic messages need the WhatsApp Business API (iteration 2).
- Alerts show inside the app and as a WhatsApp summary the owner sends to themself. Push alerts while the app is closed need a small server (iteration 2).
- UPI payments are confirmed by hand. Automatic confirmation needs a payment gateway such as Razorpay (iteration 2).

## Iteration 2 ideas

Worker ledger and contract payments, worker workload and availability, GST reports, Tamil labels, cloud sync across devices, automatic WhatsApp reminders.

## Files

- `index.html`, `css/app.css`: shell and styles
- `js/app.js`: router, Today, Settings, backup, sample data
- `js/neworder.js`: the 3-step order screen
- `js/orders.js`: board, list, order detail and actions
- `js/customers.js`: families, members, saved sizes
- `js/garments.js`: dress types, measurement fields, style options (edit to match the shop)
- `js/share.js`: bill text/picture, job card, WhatsApp, UPI QR, print
- `js/sketch.js`: Pencil drawing pad
- `js/db.js`: IndexedDB storage
- `vendor/qrcode.js`: QR generator (MIT, Kazuhiko Arase)
