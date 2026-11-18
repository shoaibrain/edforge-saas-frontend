# Button

Seven variants on the action and surface tokens, three sizes, a loading state.

Production structure from `packages/ui/src/components/Button.tsx`, unchanged; only colour comes from the new tokens. Primary is now brand teal #2b6f7a (was green #0f6e56); danger is the red crayon.

## Consumer provides
- Sentence-case label; `variant` primary · secondary · outline · ghost · tonal · danger · link; `size` sm 32 · md 40 · lg 48 · icon; `isLoading`.
- One primary per view. Icon-only actions use IconButton with a label.
