---
name: whereisit-2d-figma
description: >-
  Generate 2D Strava Keychain production frames in Figma (Strava-Keychain file) from live WhereIsIt paid orders via the whereisit MCP server and figma_figma MCP. Use whenever the user asks to create 2D keychain designs, prepare a new PO batch in Figma, pull paid WhereIsIt orders to Figma, or build Strava route vectors and clean satellite maps for keychain production.
---

# WhereIsIt 2D Keychain Design Workflow (Figma)

This skill connects the **WhereIsIt MCP** (`whereisit`) with **Figma MCP** (`figma_figma`) to produce print-ready 2D keychain frames (`600 × 981 px`) before the user manually creates the 3D model.

## Figma Source of Truth
- **File Key**: `6QzW54uKwCbpeThNcl7QwL` (`Strava-Keychain`)
- **Reference Completed Section (`PO BATCH 2`)**: node `288:2`
- **Reference Template Frame**: `159:7` (`600 × 981 px`)
  - `MAPS` (`600 × 700` at `x:0, y:0`): **Satellite mode** map, cleaned of ALL road labels/text, with **saturation lowered to -100% (high-contrast Black & White / grayscale)** matching `Davit Flatino KeyChain Only` for customer approval preview.
  - `Ellipse 1` (`31 × 31` at `x:285, y:16`): Top center keychain ring hole (white circle)
  - `Vector`: Crisp vector path tracing the Strava GPS route in the customer's requested **Route Color** (e.g. Orange `#FC4C02`, Blue `#002BFF`, White `#FFFFFF`, etc.)
  - `Group 8` (checkered finish flag circle) & `Ellipse 3` (green start dot): Repositioned to exact start & finish points of the route vector
  - `Name Label_57mm(L)` (`600 × 281` at `x:0, y:700`):
    - Left name text (e.g. `Davit Flatino`)
    - Right event title + vertical divider bar (e.g. `JAKARTA RUNNING FESTIVAL 2026 HM`)
    - Bottom 3 metrics: `Distance`, `Pace` (or `Elev Gain` if customer chose `EG`), `Time`

## Step-by-Step Procedure

1. **Fetch Paid Orders from WhereIsIt MCP**
   - Call `whereisit` MCP tool `list_design_orders` with `filter: "NEEDS_DESIGN"` (or `"ALL_PAID"`).
   - Extract for each order: `orderId`, `variationName` (`Keychain Only` / `Emoney` / `Flazz` / `Brizzi` / `Slot Kosong`), `designSpecs.keychainText`, `designSpecs.stravaUrl`, `designSpecs.metricDisplay` (`Pace` or `EG`), and `designSpecs.routeColor`.
   - Split `keychainText` on `/` when formatted as `RUNNER NAME / EVENT NAME` (left = Runner Name, right = Event Name).

2. **Collect Strava Route & Stats**
   - For each order's `stravaUrl`, obtain:
     - Exact stats: `Distance`, `Pace` (or `Elevation Gain`), and `Time`.
     - Route map / GPS polyline (via user-provided Strava screenshot/GPX or browser inspection if logged in).
   - Clean all road labels/text from the satellite map (or render clean B&W Esri/Google satellite imagery with zero labels), trace the route cleanly as an SVG vector line in `designSpecs.routeColor`, and place the template Start (green dot) & Finish (checkered flag) markers at the route endpoints.

3. **Build / Update Batch Frames in Figma**
   - Load the `figma-use` skill before calling `figma_figma` `use_figma`.
   - Create or locate the target batch section (e.g., `PO BATCH 3`) next to `PO BATCH 2` (`288:2`).
   - Clone template frame `159:7` for each order, rename the frame to `<Runner Name> <Variant>` (e.g. `DAVID — KeyChain Only` or `ARIS PRADANA — Flazz`), update all text layers (Name, Event, Distance, Pace/EG, Time), replace the map image, insert the vector route path in the requested color, and position `Group 8` (finish) and `Ellipse 3` (start).

4. **Confirm & Sync Status**
   - Present a screenshot of the generated Figma batch for user review.
   - Once the user confirms the 2D design, call `whereisit` MCP `update_order_production_status` with `status: "Desain Dikonfirmasi"` so the customer automatically receives an in-app dashboard & email notification.
   - 3D modeling is performed manually by the user after 2D confirmation.
