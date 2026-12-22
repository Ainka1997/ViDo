# Spec Delta

## ADDED Requirements

### Requirement: Crisp light team workspace ergonomics
The team workspace view, milestone roadmap, and shared task rows SHALL use ViDo's light crisp surface tokens, wrapping filter controls, native button semantics, and clear visual distinction between Lead-editable and read-only task states.

#### Scenario: Viewing and filtering a team workspace on narrow screens
- **WHEN** a team member views `TeamSpaceView` and toggles milestone or assignment filters across desktop or tablet widths
- **THEN** filter controls wrap cleanly without clipping, active filters show clear selected state, and interactive controls maintain visible keyboard focus indicators.
