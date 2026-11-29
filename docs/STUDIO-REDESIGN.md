# Premium studio redesign — November 29, 2026

Erik requested a public-site remake and selected “Premium studio — restrained color, large photography, refined typography.” Preserve the SolidSite identity and current company contact channels. This is a visual/content presentation change; the 104-product catalog, canonical service pages, quote intake, attribution, dedicated conversion and private dashboard remain working.

## Design plan

Palette: gallery white #fafbf9, graphite #242b27, soft sage #e8ede8, olive gray #68716a, quiet rule #d9dfd8, existing brand red #b72c22 used sparingly. Manrope Regular for large editorial headlines; Manrope Regular/Semibold for body and controls. Barlow fonts retained for existing admin styling. Header stays compact; hero opens with a broad left-aligned headline and a short right-hand project invitation, followed by one large architectural image. Two generous service photographs introduce banners and applied graphics, followed by installation planning. A clean catalog preview gives real paths into products; concise coordination/process copy leads to the existing project form.

Homepage: header → editorial title + invitation → architectural photograph → brief service summary → asymmetric service photography → catalog product rail → project process → project form → FAQ → contact footer.

Review: rejected the existing cream/red display-lettering direction and decorative CSS sign specimens. Avoid fake case studies, client logos and unsupported delivery claims. Photography is the distinctive element; typography and controls stay quiet. New images are clearly identified as illustrative concepts, not client work. Shared styling applies to service, catalog, product and privacy pages while maintaining each page's content and semantic headings.

## Image provenance

Built-in image_gen tool, product-bound generated concepts:
- `public/assets/studio/storefront-concept.jpg`: premium architectural photograph of a pale limestone gallery storefront, dark bronze projecting FORM sign, understated white window lettering, live oak shadows and natural afternoon light. No people or real client attribution.
- `public/assets/studio/banner-concept.jpg`: editorial photograph of a natural-white vinyl market banner, dark forest green typography, visible grommets and mounting, pale concrete wall and daylight. Fictional Garden Market concept.

Original prompts and generation paths are recorded in the task conversation. No completed-work claim is attached to either image. Existing supplier product examples retain their provenance labels. Manrope fonts and OFL license copied from the portfolio's existing licensed font assets.

- `public/assets/studio/window-concept.jpg`: white vinyl lettering and a frosted lower band on a fictional wellness storefront. Original full-size PNGs retained privately under ignored `artifacts/studio-originals/`; optimized JPEGs total about 1.5 MB.

## Verification and release state

46 automated tests pass. Browser checks in TSG Chrome: desktop homepage, mobile at 390px, narrow service page at 320px, tablet at 768px; no horizontal overflow. Catalog search returned matching acrylic products; product detail and the product quote path remain intact. Mobile menu opens and closes. A local-only form submission returned SS-8B2F6308A7E5 in temporary preview storage; no production lead was created. Brand and contact privacy scan found no personal-name references in public text/assets.

Publishing is authorized. Dashboard commits dcfd360 and 4c23b46 are pushed to production main, and ADMIN_EMAIL / ADMIN_PASSWORD_HASH have been configured and read back privately with existing settings preserved. However, Railway rejects new deployments. CLI says trial expired; the authenticated project UI confirms the actual workspace subscription is unpaid. Active production remains dba112d / deployment 20b3045d-fb95-4c5f-8e15-37626d717e38. No dashboard migration/backup has executed in production yet. Do not call either change live until Railway accepts the release and live checks pass.

Resume after billing resolution: deploy the final commit to existing Signs project/service/environment from ADMIN-DASHBOARD.md. Use a clean `git archive` directory if CLI deployment is needed; never upload ignored artifacts containing credentials. Check successful deployment, public pages, /admin login with the previously approved credential, existing lead readability and anonymous denial. No additional publication approval is needed.
