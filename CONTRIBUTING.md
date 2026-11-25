# Contributing to StadiumX

Thank you for contributing to StadiumX! Follow these guidelines to submit pull requests and maintain production-grade standards.

## Code Standards & Guidelines

1. **Strict TypeScript**: Do NOT use `any`. Always define central types in `src/shared/types/index.ts`.
2. **Security First**:
   - NEVER commit API keys or Firebase secrets to repository code.
   - All AI calls must go through the Express server proxy (`/api/ai/query`).
   - Firestore security rules in `firestore.rules` must be updated and tested for any new data collections.
3. **Linting & Formatting**:
   - Run `npm run lint` before creating a pull request.
   - Format code using `npm run format`.
4. **Testing**:
   - Unit tests must be included for business logic in `src/features/`.
   - Run `npm run test` to verify Vitest tests pass.
