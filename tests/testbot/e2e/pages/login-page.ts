// Page object for /login.
import type { Page } from "@playwright/test";
import { baseUrl } from "../support/items-api";

export class LoginPage {
  constructor(private readonly page: Page) {}

  readonly email = () => this.page.getByLabel("Email");
  readonly password = () => this.page.getByLabel("Password");
  readonly submit = () => this.page.getByRole("button", { name: "Sign in" });

  async goto(): Promise<void> {
    await this.page.goto(`${baseUrl}/login`);
  }

  /** Signs in with the run's UI login (SKYRAMP_UI_USERNAME / SKYRAMP_UI_PASSWORD). */
  async signIn(): Promise<string> {
    const username = process.env.SKYRAMP_UI_USERNAME;
    const password = process.env.SKYRAMP_UI_PASSWORD;
    if (!username || !password) {
      throw new Error("SKYRAMP_UI_USERNAME and SKYRAMP_UI_PASSWORD must be set to sign in");
    }
    await this.email().fill(username);
    await this.password().fill(password);
    await this.submit().click();
    return username;
  }
}
