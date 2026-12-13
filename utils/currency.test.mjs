import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatRupiah } from './currency.ts';

describe('formatRupiah', () => {
    it('formats a positive amount as whole Indonesian rupiah', () => {
        assert.equal(formatRupiah(12500), 'Rp 12.500');
    });
});
