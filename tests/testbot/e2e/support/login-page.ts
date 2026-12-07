// Page object for the sign-in page (/login).
import type { Locator, Page } from "@playwright/test";
import { baseUrl } from "./items-page";

export class LoginPage {
  readonly page: Page;
  readonly email: Locator;
  readonly password: Locator;
  readonly signIn: Locator;

  constructor(page: Page) {
    this.page = page;
    this.email = this.page.getByLabel("Email");
    this.password = this.page.getByLabel("Password");
    this.signIn = this.page.getByRole("button", { name: "Sign in" });
  }

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }
}
