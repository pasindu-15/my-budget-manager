export class DuplicateNameError extends Error {
  constructor(name: string) { super(`A category named "${name}" already exists`); this.name = 'DuplicateNameError'; }
}
export class CategoryNotInMonthError extends Error {
  constructor(public categoryName: string, public monthId: string) {
    super(`"${categoryName}" isn't in ${monthId}`);
    this.name = 'CategoryNotInMonthError';
  }
}
export class InvalidAmountError extends Error {
  constructor(message = 'Amount must be a whole number more than 0') { super(message); this.name = 'InvalidAmountError'; }
}
