export class ReviewTierRulesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReviewTierRulesError";
  }
}
