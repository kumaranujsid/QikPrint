# QikPrint

> A smart, location-aware printing platform connecting users with nearby print shops for fast, hassle-free document and photo printing.

<!-- Optional: Add badges here -->
<!-- [![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) -->

## Overview

**QikPrint** streamlines the local printing experience by helping users discover nearby print shops, check availability and pricing/services, upload or queue print jobs, and pick up prints without waiting in long lines or emailing files on the spot.

## Key Features

- **QikPrint Shop Discovery:** Find local print shops based on location, distance, and available services (B&W, color, bulk printing, binding, photo prints, etc.).
- **Print Job Preparation:** Upload documents and configure print preferences (page range, copies, color mode, paper size, double-sided) ahead of time.
- **Order Tracking & Status Updates:** Track print jobs from submission to ready-for-pickup.
- **Shop Management (if applicable):** Manage incoming print queues, pricing, operating hours, and order fulfillment.

## Tech Stack

Update the sections below to match your repository's actual stack:

- **Frontend:** <!-- e.g., React, Next.js, TypeScript, Tailwind CSS -->
- **Backend / API:** <!-- e.g., Node.js, Express, NestJS, Python/FastAPI -->
- **Database & Storage:** <!-- e.g., PostgreSQL, MongoDB, Supabase, Firebase, S3 -->
- **Maps & Location:** <!-- e.g., Google Maps API, Mapbox, Geolocation API -->
- **Authentication:** <!-- e.g., JWT, OAuth, Clerk, Auth0 -->

## Project Structure

```text
qikprint/
├── client/          # Frontend application (if applicable)
├── server/          # Backend API & services (if applicable)
├── shared/          # Shared types, schemas, or utilities (if applicable)
└── README.md
```

## Getting Started

### Prerequisites

Make sure you have the following installed:

- [Node.js](https://nodejs.org/) (v18+ recommended)
- Package manager (`npm`, `pnpm`, or `yarn`)
- <!-- Add other prerequisites like Docker, PostgreSQL, or API keys -->

### Installation

1. **Clone the repository:**

   ```bash
   git clone https://github.com/kumaranujsid/qikprint.git
   cd qikprint
   ```

2. **Install dependencies:**

   ```bash
   # Root or specific workspaces
   npm install
   ```

3. **Configure environment variables:**

   Create a `.env` file (or `.env.local`) in the appropriate directory and add required keys:

   ```env
   PORT=3000
   DATABASE_URL=your_database_url
   MAPS_API_KEY=your_maps_api_key
   ```

4. **Run the application:**

   ```bash
   npm run dev
   ```

## Usage

1. Open the app and allow location access (or search for a location).
2. Browse nearby print shops and compare services or pricing.
3. Upload your file(s), configure print settings, and submit your print order.
4. Head to the shop once your order is marked ready.

## Roadmap

- [ ] Real-time shop queue & estimated wait times
- [ ] Online payment & instant pickup codes
- [ ] Ratings and reviews for local print shops
- [ ] Mobile app support

## Contributing

Contributions are welcome! If you'd like to improve **QikPrint**:

1. Fork the repository.
2. Create a feature branch (`git checkout -b feature/amazing-feature`).
3. Commit your changes (`git commit -m "Add amazing feature"`).
4. Push to the branch (`git push origin feature/amazing-feature`).
5. Open a Pull Request.

## License

This project is licensed under the [MIT License](LICENSE) — update this if you use a different license.



## Upload limits and cleanup

- Each customer phone can have 3 jobs waiting and each shop 100; a shop folder holds at most 300 files. Files must be PDF, JPG, PNG or WebP, up to 10 MB.
- Files and jobs still waiting after 24 hours are removed (job status `expired`) by the `cleanup-temp-docs` Edge Function, scheduled hourly (`supabase/cleanup-schedule.sql`).
- Single or double-sided printing chosen by the customer is applied when printing.

## Prices, payments and order tracking

- Each shop sets its own black-and-white and colour price per page (Settings → Prices & Payments). Customers see the total before sending.
- Payment can be pay-at-counter, the shop's own UPI ID (customer pays, shop taps "Confirm payment received"), or Razorpay on the shop's own account (auto-confirmed). The Razorpay key secret is stored in a table no browser can read and is used only by the `create-razorpay-order` and `verify-razorpay-payment` edge functions.
- The server calculates the total, so a customer cannot change the price. Customers get a token number and a live queue position.
- Auto-print only prints paid orders. Unpaid orders wait until payment arrives.

## Pages per sheet

Customers can print 2, 4, 6 or 9 PDF pages on one sheet (A4 or Legal). The pages are combined on the customer's device, the price is charged per sheet, and it works together with page selection. It is available on both the web upload page and the shop Wi-Fi page.

## Shop tools (v0.3.0)

Settings → **Shop tools**: pause orders or set opening hours with a message for customers, add a Legal-paper surcharge, a minimum order and a bulk discount, and offer extra services (lamination, binding) that customers can tick. Totals are always worked out in the database.
Settings → **Sales**: daily printed orders, sheets and money paid online / at the counter / still owed, with CSV download.
The orders screen warns (with a beep, and a notification if allowed) when a ready order has waited 3 minutes without printing. Super admins can suspend or reactivate a shop from `/admin`.

## WhatsApp "order ready" (v0.4.0)

Customers can enter an optional mobile number on the upload page. After an order is printed, the shop's order card shows **Notify on WhatsApp**, which opens a ready-made message in WhatsApp (free click-to-chat, no business account). Migration: `supabase/migrations/20261224000000_customer_phone.sql`.

## Photo sheets, dues and Hindi dashboard

- **Passport / ID photo sheets:** on the customer page, after choosing a photo, pick Passport (35×45 mm), Stamp (20×25 mm) or Visa (2×2 in). The page tiles copies on the sheet with cut lines and picks the orientation that fits most photos (for example 30 passport photos on A4, 8 on a 4×6).
- **Udhaar / Dues:** Settings → *Udhaar / Dues* is a private ledger for customers who take print-outs on credit. Add credit or payments, see balances, send a WhatsApp reminder. Migration: `supabase/migrations/20261227000000_customer_dues.sql`.
- **Hindi dashboard:** a language button in Settings switches the most-used shop dashboard labels (order status, payment badges, settings tabs) to Hindi. Other screens are still English.
