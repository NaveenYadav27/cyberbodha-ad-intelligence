# CyberBodha Ad Intelligence

Build a new standalone internal web application named “CyberBodha Ad Intelligence” for competitor marketing research of cybersecurity training institutes in India. This is an internal research tool, not an ad-buying tool. Use a premium dark enterprise dashboard with CyberBodha branding, clean cyan/blue accents, responsive desktop-first layout.

Core objective: let an admin track publicly observable Instagram/Facebook competitor ads and manually supplied competitor evidence, analyse creative and funnel approaches, and estimate lead volumes transparently without presenting estimates as facts.

Important platform/data limitations and compliance: do NOT scrape Instagram, bypass login, automate personal-account collection, or claim access to private ad account metrics. Build a compliant data-ingestion design around Meta Ad Library/public ad URLs and user-entered observations/uploads. Show that public ad libraries generally do not disclose actual lead counts or cost per lead for competitors. Separate observed facts, user-entered claims, modelled estimates, and unknowns. Never fabricate competitor lead counts. Provide estimate ranges only when assumptions are explicitly entered, with confidence and formula displayed. For example estimated leads = estimated impressions × assumed CTR × assumed lead conversion rate; label all inputs as assumptions unless verified. Allow the user to enter ad spend only when publicly disclosed or supplied by user, and distinguish it from estimates.

Create these sections and functional screens:
1. Executive Overview: competitor count, active ads observed, newly discovered creatives, offer themes, CTA mix, channel mix, and estimate coverage. Use clearly labelled demo/sample data until user adds real records; mark sample data visibly.
2. Competitor Directory: add/edit competitor name, Instagram handle, website, location, course categories, WhatsApp/phone contact (optional), notes, verification status, source links. Seed SecuEyes Technologies (@secueyestechnologies, secueyes.in) as an unverified observed profile based on user-provided screenshot; record 19 posts, 146 followers, 3 following as screenshot observations, not current live metrics. Add note: screenshot profile claims cybersecurity training, No-Code VAPT, placement assistance, “Learn • Practice • Get Hired”. Do not conflate with SecurEyes Techno Services.
3. Ad Library / Creative Vault: save ad URL, platform, advertiser, first/last seen dates, status, format, creative image/video upload, headline, primary text, offer, CTA, landing page, WhatsApp destination, target geography, course, price, duration, placement/certification claims, and source/evidence. Filters: competitor, platform, course, format, CTA, offer, geography, active/inactive, date range, keyword. Grid/list views.
4. Creative Analysis: tag hooks (career outcome, fear/problem, salary, certification, free demo, discount, urgency, placement), audience, pain point, proof, offer, CTA, funnel destination. Provide editable AI-style analysis with rationale and source evidence; don't claim real AI API integration unless implemented.
5. Funnel Mapper: visual journey Instagram/Facebook ad → profile → landing page/form → WhatsApp/call → counselling → payment/enrolment. Record each observed step, friction, response-time evidence, follow-up sequence, and confidence. Include screenshot/evidence attachments and notes.
6. Lead Intelligence: show actual leads only for our own connected/entered data. For competitors, show “estimated lead range” with assumption editor (impressions, CTR range, landing/WhatsApp conversion range) and formula, low/base/high outputs, confidence, timestamp, and methodology. Clearly display “not verified competitor lead data”. Add scenarios and sensitivity controls.
7. Comparison: compare up to 5 institutes across offers, fees, duration, course focus, creatives, CTAs, funnel complexity, proof, and lead-estimate assumptions. Show gaps and opportunities for CyberBodha.
8. Research Inbox: quick-add Instagram profile/ad URL, notes, screenshot upload, tags, and follow-up status.
9. Reports: export a competitor brief (print-friendly) with evidence, creative breakdown, funnel map, assumptions and recommendations.
10. Settings: team roles (admin/analyst/viewer), data provenance labels, retention and export controls.

Data model: competitors, ads, creative_assets, observations, funnel_steps, estimate_scenarios, evidence_sources, tags, notes. Use Lovable Cloud database if available; otherwise build a fully functional local demo with clear persistence status. Include CRUD, search, filters, seed records, responsive charts and empty states. Use realistic but explicitly fictional sample data for other competitors; mark every sample clearly. Add a dedicated “Data integrity” legend: Observed, User supplied, Estimated, Unknown.

Do not connect Meta APIs or request credentials as part of this initial build. Do not launch ads or send messages. Prioritise a working MVP with clean UX, useful sample dashboard, competitor and ad management, editable assumptions, and exportable report.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4182e558-4f6f-48be-a038-04aaae340b30).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
