# Maninou Shop

The online store of **Maninou Shop**, a men's clothing boutique next to the Borj El Mokrani in
Bordj Bou Arréridj, Algeria ([@maninou_shop34000](https://www.instagram.com/maninou_shop34000/) on Instagram).

Customers browse the collection, pick a colour and a size, and order in a few taps. There are no
accounts and no online payment: the shop calls each customer to confirm the order, ships it with
Yalidine, and the customer pays on delivery.

**Live:** https://maninoushop.com

## The shop

- **A clothes rail for a home page.** The home page opens on a rail of garments under the dusk sky
  and dark ridge of the shop's logo. Visitors drag the rail, and the garments swing as it moves. Below it
  come the new arrivals and the current promotions. The footer links to the boutique on the map, its
  Instagram and WhatsApp.
- **Shop page.** Search, filters for category, colour, price, new arrivals, promotions and stock, and
  sorting by newest or by price. Filters are kept in the page address, so a filtered view can be shared.
- **Product pages.** Photos and videos, colour and size choice with the units left, fabric and care
  details, and similar pieces. The order form is on the page itself, so a customer can order without
  going through the cart.
- **Cart and checkout.** Name, phone number, wilaya (all 69), then home delivery to a commune or pickup at
  a chosen Yalidine office. The exact Yalidine price for that commune or office is added to the total, so
  the customer sees the amount they will pay at the door before confirming.
- **Three languages.** The shop's pages come in Arabic by default, laid out right to left with a
  handwritten font for headlines, and in French and English. Product names and descriptions are written
  once, in French.

## The admin

Behind a single password, the shop owner has:

- **Overview:** the orders to call, sales totals, sizes running low and the latest orders.
- **Products:** name, description and fabric in French, prices and sale prices, colours, photos and videos,
  stock for each size and colour, and a choice of which pieces hang on the home page rail.
- **Categories:** each with its own list of sizes (letters, waist sizes, suit sizes), in the order they
  appear in the shop.
- **Orders:** search, status (new, no answer, confirmed, shipped, delivered, returned, cancelled),
  internal notes, tracking numbers and printing. Stock is held as soon as an order arrives and returned
  if it is cancelled or sent back. Finished orders can be deleted without changing the sales totals.
- **Yalidine:** one click turns a confirmed order into a Yalidine parcel, with its tracking number and the
  label to print. Orders then move to shipped, delivered or returned on their own, following Yalidine's
  tracking.
- **Order alerts:** each new order can also arrive on the owner's WhatsApp, with the customer, the
  items and the amount to collect.
- **Ad pixels:** Meta, TikTok, Snapchat and Google tag, switched on from the admin, with server-side
  purchase events for Meta and TikTok.
- **Passwords:** the shop owner and the developer each have their own; changing one signs out only that
  person's other sessions.

## How it's built

| Part | Built with |
|---|---|
| Shop and admin | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Zustand, i18next |
| API | Hono on Cloudflare Workers, with zod validation |
| Data | Firebase Firestore (products, orders), Cloudflare KV (the catalog copy shoppers read), Cloudflare R2 (photos and videos) |
| Delivery | Yalidine API: communes, offices and prices, parcels and tracking, kept under its rate limits |
| Alerts | WhatsApp Cloud API (Meta) |
| Domain | maninoushop.com, registered with Cloudflare |

A single Cloudflare Worker serves both the shop and its API at maninoushop.com. Photos and videos come
from R2 through Cloudflare's cache at media.maninoushop.com. Shoppers read a copy of the catalog kept
in KV, so browsing never touches the database. Each order runs in one Firestore transaction that reads
prices and stock again on the server and holds the stock. Once an hour, the Worker checks Yalidine for
parcel updates. All hosting runs on free plans; the domain is the only running cost.

### Security

- HTTPS only: the shop's other addresses send visitors to https://maninoushop.com.
- Cloudflare Turnstile on the order form.
- Rate limits on orders and on sign-in.
- A strict Content Security Policy.
- The database is closed to everything except the API.
- The admin password is hashed with PBKDF2.

## Repository

```
frontend/   the shop and the admin (React)
backend/    the API (Cloudflare Worker), the database rules and a few maintenance scripts
```

The Maninou Shop name and logo belong to the boutique.
