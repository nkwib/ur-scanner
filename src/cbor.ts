/**
 * `true` when every length the CBOR item declares fits in its bytes. bc-ur's
 * CBOR reader acts on a declared length before it looks for the data, so a few
 * bytes that claim billions of items freeze or crash the page
 * (ngraveio/bc-ur#67). Indefinite lengths do not fit: a UR body is dCBOR, which
 * forbids them.
 */
export function lengthsFit(cbor: Uint8Array): boolean {
	let offset = 0;
	let pending = 1;
	while (pending > 0) {
		// Every item still to come takes at least one byte.
		if (offset + pending > cbor.length) return false;
		const head = cbor[offset++]!;
		const major = head >> 5;
		let value = head & 0x1f;
		if (value > 27) return false;
		if (value > 23) {
			const end = offset + 2 ** (value - 24);
			if (end > cbor.length) return false;
			for (value = 0; offset < end; offset++) value = value * 256 + cbor[offset]!;
		}
		pending--;
		if (major === 2 || major === 3) offset += value;
		else if (major === 4) pending += value;
		else if (major === 5) pending += value * 2;
		else if (major === 6) pending++;
	}
	return offset <= cbor.length;
}
