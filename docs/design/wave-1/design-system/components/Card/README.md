# Card

The section surface: background-secondary, 16px radius, border-primary at 60%, elevation-raised.

Production structure from `packages/ui/src/components/Card.tsx`, unchanged; only colour comes from the new tokens.

## Consumer provides
- `CardHeader` / `CardContent` / `CardFooter` (16px × 24px padding, rules in border-secondary). Use `SectionCard` for titled sections.
- In dark the header rule is now a real colour (#2c3b37) instead of pure white at full strength.
