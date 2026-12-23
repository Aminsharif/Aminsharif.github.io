/* ==========================================================================
   SITE CONFIGURATION
   --------------------------------------------------------------------------
   Public, non-secret settings for the static site. Do not put API keys,
   SMTP passwords or private tokens in this file.

   The contact form, proposal form and consultation request form post to
   FormSubmit.co (https://formsubmit.co) so the site keeps working as plain
   static files on GitHub Pages. The first submission to a new address may
   trigger a one-time activation email from FormSubmit.
   ========================================================================== */
window.SITE_CONFIG = {
  /* Public contact email shown across the site and used for form delivery. */
  contactEmail: "info@aminsharif.com",

  /* FormSubmit AJAX endpoint for the public contact email (not a secret). */
  formEndpoint: "https://formsubmit.co/ajax/info@aminsharif.com",

  /* Canonical origin used for metadata and confirmation links. */
  siteOrigin: "https://aminsharif.com",

  /* Clean page paths used after successful form submissions. */
  thankYouPath: "/thank-you",
  bookingConfirmedPath: "/book-consultation/confirmed",

  /* Public profile links and online booking path. */
  githubUrl: "https://github.com/Aminsharif",
  linkedinUrl: "https://www.linkedin.com/in/amin-sharif-a8323588/",
  bookingUrl: "/book-consultation"
};
