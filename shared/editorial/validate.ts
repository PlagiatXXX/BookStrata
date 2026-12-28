// Общий код входит и в изолированную Docker-сборку backend/.
export { validateInput, validateResponse } from '../../backend/src/shared/editorial/validate';
export { parseResponseJson } from '../../backend/src/shared/editorial/responseJson';
export { locate, overlaps } from '../../backend/src/shared/editorial/groups';
export { sections as reviewSections } from '../../backend/src/shared/editorial/types';
export type { Step, Section, ValidationError, ValidationResult, Proposal } from '../../backend/src/shared/editorial/types';
