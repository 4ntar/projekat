// Test-database isolation: only databases named *_test or *_e2e may be wiped by the test suite.
import { assertDisposableDatabase as assertSuffix, truncateAllTables as truncate } from "../../src/core/db/truncate.ts";

const TEST_SUFFIXES = ["_test", "_e2e"] as const;

export const assertDisposableDatabase = (url: string): void => assertSuffix(url, TEST_SUFFIXES);
export const truncateAllTables = (migratorUrl: string): Promise<void> => truncate(migratorUrl, TEST_SUFFIXES);
