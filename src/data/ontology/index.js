// Registry of professional disciplines. Adding a discipline = adding a JSON file
// with the same shape and registering it here. No other code changes are needed.
import seniorUx from './senior-ux-enterprise.json';
import serviceDesigner from './service-designer.json';
import sharedRules from './shared-rules.json';

export const DISCIPLINES = [seniorUx, serviceDesigner];
export const RULES = sharedRules;

export function getDiscipline(id) {
  return DISCIPLINES.find((d) => d.id === id) || DISCIPLINES[0];
}

export function categoryOf(discipline, categoryId) {
  return discipline.categories.find((c) => c.id === categoryId) || { id: categoryId, name: categoryId, color: '#7c8a80' };
}
