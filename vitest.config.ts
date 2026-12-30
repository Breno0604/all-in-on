import { defineConfig } from 'vitest/config'

// Testes escritos com node:test (dashboard, export, kanban, table, tasks)
// ficam fora do Vitest até serem convertidos; ver relatório QA rodada 1.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: [
      '**/node_modules/**',
      'src/features/dashboard/**',
      'src/features/export/**',
      'src/features/kanban/**',
      'src/features/table/**',
      'src/features/tasks/**',
    ],
  },
})
