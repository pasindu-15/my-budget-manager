import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// The full suite runs files in parallel; give live-query re-renders room under load.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => cleanup());
