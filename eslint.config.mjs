/**
 * ESLint flat configuration enabling @firebase/eslint-plugin-security-rules
 * for static security analysis of DRAFT_firestore.rules and firestore.rules.
 */
import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', 'server.ts', '*.ts'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
