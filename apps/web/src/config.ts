export const GITHUB_REPO_URL = "https://github.com/aziztarchoun/T3adi";

/**
 * T3adi's public email address. While it is empty, the menu offers GitHub
 * instead.
 */
export const CONTACT_EMAIL: string = "";

/**
 * Places that stand in for the user's position. Never on the public website:
 * someone could send a report from the wrong place.
 */
export const SHOW_TEST_LOCATIONS =
  import.meta.env.DEV || import.meta.env.VITE_TEST_LOCATIONS === "true";
