import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fromLocalDateString, toDateInputValue, toLocalDateString } from './date.ts';

describe('date-only conversion', () => {
    it('preserves the selected local day when saving a Date', () => {
        const selectedDate = new Date(2025, 2, 2);

        assert.equal(toLocalDateString(selectedDate), '2025-03-02');
    });

    it('parses a stored date-only value as a local calendar date', () => {
        const date = fromLocalDateString('2025-03-02');

        assert.equal(date.getFullYear(), 2025);
        assert.equal(date.getMonth(), 2);
        assert.equal(date.getDate(), 2);
    });

    it('keeps a date-only form value on the same calendar day when converting it for storage', () => {
        const date = fromLocalDateString('2025-03-02');

        assert.equal(toLocalDateString(date), '2025-03-02');
    });

    it('does not shift a date-only form value west of UTC', () => {
        assert.equal(toDateInputValue('2025-03-02'), '2025-03-02');
        assert.equal(toLocalDateString(fromLocalDateString('2025-03-02')), '2025-03-02');
    });
});
