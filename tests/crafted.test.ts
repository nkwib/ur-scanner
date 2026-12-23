import { UR, URDecoder, UREncoder } from '@ngraveio/bc-ur';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { URReceiver } from '../src/receiver.js';
import type { DecodedUR } from '../src/types.js';
import { loadFixture } from './helpers.js';

const multi = loadFixture('bytes.multipart.json');

/** Bytewords, checksum included, for a body that need not be valid CBOR. */
const body = (hex: string) =>
	UREncoder.encodeSinglePart(new UR(Buffer.from(hex, 'hex'), 'bytes')).slice('ur:bytes/'.length);

/** The first part of a message that claims `total` fragments of ten bytes. */
const firstOf = (total: number) =>
	body(`85011a${total.toString(16).padStart(8, '0')}1a000186a0014a01010101010101010101`);

const crafted: [string, string][] = [
	['an array that declares 4 billion items', `1-2/${body('9affffffff01')}`],
	['an array that never ends', `1-2/${body('9f01')}`],
	['a map that declares 4 billion entries', `1-2/${body('baffffffff01')}`],
	['an oversized array inside the part', `1-2/${body('85019affffffff')}`],
	['a fragment longer than the part', `1-2/${body('85010218640158ff01')}`],
	['more than 10,000 fragments', `1-10001/${firstOf(10_001)}`],
	['a fragment count that is not plain digits', `1-0x2711/${firstOf(10_001)}`]
];

describe('crafted parts', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	// The stub keeps a regression from hanging the run: bc-ur would act on these.
	it.each(crafted)('drops %s before bc-ur reads it', (_name, path) => {
		const receivePart = vi.spyOn(URDecoder.prototype, 'receivePart').mockReturnValue(false);
		const onIgnore = vi.fn();
		new URReceiver({ onIgnore }).addPart(`ur:bytes/${path}`);
		expect(receivePart).not.toHaveBeenCalled();
		expect(onIgnore).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: 'malformed' }));
	});

	it('accepts a part that declares exactly 10,000 fragments', () => {
		expect(new URReceiver().addPart(`ur:bytes/1-10000/${firstOf(10_000)}`).expectedPartCount).toBe(10_000);
	});

	it('refuses to decode a payload that declares more items than it holds', () => {
		let result: DecodedUR | undefined;
		new URReceiver({ onComplete: (ur) => (result = ur) }).addPart(`ur:bytes/${body('9a0100000001')}`);
		expect(result?.cbor).toHaveLength(6);
		expect(() => result?.decodeCbor()).toThrow(expect.objectContaining({ code: 'DECODE_FAILED' }));
	});

	it('completes a scan that also saw crafted parts', () => {
		const rx = new URReceiver();
		for (const [, path] of crafted) rx.addPart(`ur:bytes/${path}`);
		for (const part of multi.parts) if (rx.addPart(part).complete) break;
		expect(rx.isComplete).toBe(true);
	});
});
