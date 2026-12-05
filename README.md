# SHEIN Inspired Storefront

## Run locally

```bash
npm install
copy .env.example .env
npm run dev:api
```

In a second terminal, run `npm run dev` and open `http://localhost:3000`.

Open `http://localhost:3000/dashboard` for the operations dashboard. Enter the value configured as `ADMIN_KEY` in `.env`. The dashboard includes revenue and order metrics, catalog health, customer search, order visibility, and role management for customer, support, editor, and admin access.

The Express API listens on `http://localhost:4000` and creates `data/shein.db` automatically. Available resources include products, categories, authentication, cart, wishlist, orders, and health checks. Admin catalog and order-management routes use the `x-admin-key` header and are protected by `ADMIN_KEY`. See `server/index.ts` for the route contract.

## Deployment

The frontend deploys to GitHub Pages through `.github/workflows/deploy.yml`. The Express API requires a Node host; `render.yaml` is ready to deploy it on Render with a persistent SQLite disk.

After deploying the Render service, set a long random `ADMIN_KEY`, add its URL as the GitHub repository variable `NEXT_PUBLIC_API_URL` with the `/api` suffix, then rerun the Pages workflow. Set the API's `FRONTEND_URL` to `https://vikeshrajput.github.io`.

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
