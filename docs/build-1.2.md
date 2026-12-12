# Round 3 build 1.2

Release tag: `round-3-build-1.2`

Live shop: https://voice-shopper-1-2-production.up.railway.app

The shop is still called Voice Shopper. Build 1.1 ended at tag `round-3-build-1.1-end`. This build keeps that floor. Aisle signs are the same as build 1.1: General Groceries, Packaged Foods, Beverages, Snacks, Staples, Personal Care, Home Care, and Household Goods. Fresh Produce and Dairy & Frozen stay across the top. The Soft Drinks row on Beverages is still named Soft Drinks.

A brand is a child of the category a shopper would have said. Pepsi, Coca-Cola, and Red Bull belong to Soft drink, on Beverages, aisle C, bay 2. Saying the brand walks to that bay and the English line names the category: “Pepsi. Soft drink. Beverages, C, bay 2.” Saying “soft drink” or “cola” asks which of those three. The floor sign does not change.

| Category on the 1.1 sign | Brands under it |
| --- | --- |
| Soft Drinks | Pepsi, Coca-Cola, Red Bull |
| Juices & Drinks | Maaza, Slice, Fanta |
| Tea & Coffee | Taj Mahal; Bru or Sunrise |
| Water | Bisleri, Kinley |
| Biscuits & Cookies | Parle-G, Good Day; Oreo, Monaco |
| Chips & Crisps | Lay's, Bingo |
| Namkeen | Haldiram's, Bikaji |
| Cooking Essentials | Fortune, Saffola |
| Soaps, hair, oral care | Lux, Lifebuoy; Clinic Plus, Head & Shoulders; Colgate, Pepsodent |
| Laundry and dishwash | Surf Excel, Ariel; Vim, Pril |

Rice, dal, sugar, atta, produce, and most dairy rows stay the product itself.

`node server.js` is still the kiosk. The catalog is still the only aisle, price, and stock. With `DATABASE_URL` set, that catalog lives in Postgres. Without it, the kiosk keeps the JSON files. The page is unchanged.
