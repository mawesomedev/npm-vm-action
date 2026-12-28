const require_rolldown_runtime = require("./rolldown-runtime-15335311.cjs");
let node_crypto = require("node:crypto");
let node_fs = require("node:fs");
let node_path = require("node:path");
const require_commonjs$2 = require("./commonjs-39714f48.cjs");
const require_messages = require("./messages-eb3f1874.cjs");
const require_lease = require("./lease-ff3a55d9.cjs");
let node_fs_promises = require("node:fs/promises");
let node_stream = require("node:stream");
let node_stream_promises = require("node:stream/promises");
let node_zlib = require("node:zlib");
let node_buffer = require("node:buffer");
const require_atomic = require("./atomic-8b895d4d.cjs");
const require_home = require("./home-afd6f4a6.cjs");
let node_child_process = require("node:child_process");
node_fs = require_rolldown_runtime.__toESM(node_fs, 1);
node_fs_promises = require_rolldown_runtime.__toESM(node_fs_promises, 1);
node_zlib = require_rolldown_runtime.__toESM(node_zlib, 1);
// src/own-npm.ts
var import_semver = /* @__PURE__ */ require_rolldown_runtime.__toESM(require_commonjs$2.require_semver(), 1);
/**
* Locates Node's own npm from the running binary (spec section 1).
* The lib dir, not the `bin/npm` link: under `--link` that link is the shim.
*/
function ownNpmRoot(execPath, platform = process.platform) {
	if (platform === "win32") return node_path.win32.join(node_path.win32.dirname(execPath), "node_modules", "npm");
	let real = execPath;
	try {
		real = (0, node_fs.realpathSync)(execPath);
	} catch {}
	return node_path.posix.join(node_path.posix.dirname(real), "..", "lib", "node_modules", "npm");
}
function findOwnNpm(execPath = process.execPath, platform = process.platform) {
	const root = ownNpmRoot(execPath, platform);
	const { join } = platform === "win32" ? node_path.win32 : node_path.posix;
	const manifest = join(root, "package.json");
	if (!(0, node_fs.existsSync)(manifest)) return null;
	let version;
	try {
		version = JSON.parse((0, node_fs.readFileSync)(manifest, "utf8")).version;
	} catch {
		return null;
	}
	if (typeof version !== "string") return null;
	return {
		root,
		version,
		cliPath: join(root, "bin", "npm-cli.js"),
		npxCliPath: join(root, "bin", "npx-cli.js")
	};
}
// src/spec.ts
var SpecError = class extends Error {
	name = "SpecError";
	field;
	/** The project's policy for this failure, when the entry declaring it could still be read. */
	onFail = "error";
	constructor(field, message) {
		super(message);
		this.field = field;
	}
};
const MAX_RANGE_LENGTH = 256;
const HASH_HEX_LENGTH = {
	sha512: 128,
	sha256: 64,
	sha224: 56
};
const ON_FAIL = /* @__PURE__ */ new Set([
	"ignore",
	"warn",
	"error",
	"download"
]);
/**
* Validates one version string before it reaches a transport argv or a message (spec RES-4).
* Build metadata other than a well-formed hash suffix is rejected: semver would silently drop it.
*/
function parseVersionSpec(raw, field) {
	if (raw.length > MAX_RANGE_LENGTH) throw new SpecError(field, `${field}: version is longer than ${MAX_RANGE_LENGTH} characters`);
	const plus = raw.indexOf("+");
	const range = (plus === -1 ? raw : raw.slice(0, plus)).trim();
	let hash = null;
	if (plus !== -1) hash = parseHash(raw.slice(plus + 1), field);
	if (import_semver.default.validRange(range) === null) throw new SpecError(field, `${field}: ${JSON.stringify(raw)} is not a semver range`);
	const exact = import_semver.default.valid(range);
	if (hash !== null && exact === null) throw new SpecError(field, `${field}: a hash needs an exact version, got ${JSON.stringify(raw)}`);
	return {
		range,
		exact,
		hash
	};
}
function parseHash(suffix, field) {
	const match = /^(sha512|sha256|sha224)\.([0-9a-fA-F]+)$/.exec(suffix);
	if (match === null) throw new SpecError(field, `${field}: unsupported hash suffix ${JSON.stringify(`+${suffix}`)}`);
	const algorithm = match[1];
	const hex = match[2].toLowerCase();
	if (hex.length !== HASH_HEX_LENGTH[algorithm]) throw new SpecError(field, `${field}: ${algorithm} hash must be ${HASH_HEX_LENGTH[algorithm]} hex characters`);
	return {
		algorithm,
		hex
	};
}
function isObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
/**
* Reads the npm requirements of a parsed `package.json` (spec RES-4).
* Returns null when the project declares nothing for npm, including when it declares only pnpm or yarn.
*/
function parseSpecs(pkg) {
	if (!isObject(pkg)) return null;
	const devEngines = pkg["devEngines"];
	if (isObject(devEngines) && devEngines["packageManager"] !== void 0) {
		const fromDevEngines = parseDevEngines(devEngines["packageManager"]);
		if (fromDevEngines !== null) return fromDevEngines;
	}
	const packageManager = pkg["packageManager"];
	if (typeof packageManager === "string" && packageManager.startsWith("npm@")) {
		const field = "packageManager";
		return {
			specs: [parseVersionSpec(packageManager.slice(4), field)],
			onFail: "error",
			field
		};
	}
	return null;
}
function parseDevEngines(value) {
	const field = "devEngines.packageManager";
	const entries = Array.isArray(value) ? value : [value];
	if (entries.length === 0) return null;
	const specs = [];
	const last = entries[entries.length - 1];
	const onFail = isObject(last) ? parseOnFail(last, field) : "error";
	try {
		for (const entry of entries) {
			if (!isObject(entry)) throw new SpecError(field, `${field}: every entry must be an object`);
			if (entry["name"] !== "npm") continue;
			const version = entry["version"];
			if (version === void 0) specs.push({
				range: "*",
				exact: null,
				hash: null
			});
			else if (typeof version === "string") specs.push(parseVersionSpec(version, field));
			else throw new SpecError(field, `${field}: version must be a string`);
		}
	} catch (error) {
		if (error instanceof SpecError) error.onFail = onFail;
		throw error;
	}
	if (specs.length === 0) return null;
	return {
		specs,
		onFail,
		field: "devEngines"
	};
}
function parseOnFail(entry, field) {
	const onFail = entry.onFail;
	if (onFail === void 0) return "error";
	if (typeof onFail !== "string" || !ON_FAIL.has(onFail)) throw new SpecError(field, `${field}: onFail must be ignore, warn, error or download`);
	return onFail;
}
/** Whether a concrete version satisfies the spec's range, hash aside (spec RES-5 and RES-6). */
function matchesRange(version, spec) {
	return import_semver.default.satisfies(version, spec.range);
}
// src/select.ts
function engineAccepts(candidate, nodeVersion) {
	return candidate.enginesNode === null || import_semver.default.satisfies(nodeVersion, candidate.enginesNode, { includePrerelease: true });
}
function hashAccepts(candidate, spec) {
	if (spec.hash === null) return candidate.keyid !== null;
	if (spec.hash.algorithm === "sha512") return sriHex(candidate.integrity) === spec.hash.hex;
	if (candidate.digests === void 0 || candidate.digests === null) return true;
	return candidate.digests[spec.hash.algorithm] === spec.hash.hex;
}
/** The hex digest of a `sha512-<base64>` SRI string, or null for any other form. */
function sriHex(integrity) {
	const match = /^sha512-([A-Za-z0-9+/=]+)$/.exec(integrity.trim());
	return match === null ? null : Buffer.from(match[1], "base64").toString("hex");
}
/** Whether Node's own npm satisfies a spec without a hash (spec RES-5). */
function ownNpmSatisfies(ownVersion, specs) {
	return specs.some((spec) => spec.hash === null && matchesRange(ownVersion, spec));
}
/**
* Picks the highest candidate matching any spec and the active Node (spec RES-6), cached first.
* Returns the reason when nothing fits, distinguishing an `engines.node` exclusion from no match at all.
*/
function selectCandidate(specs, candidates, nodeVersion) {
	let best = null;
	let excluded = null;
	for (const candidate of candidates) {
		const matching = specs.filter((entry) => matchesRange(candidate.version, entry) && hashAccepts(candidate, entry));
		if (matching.length === 0) continue;
		if (!engineAccepts(candidate, nodeVersion)) {
			if (excluded === null || import_semver.default.gt(candidate.version, excluded.version)) excluded = candidate;
			continue;
		}
		if (best === null || import_semver.default.gt(candidate.version, best.candidate.version)) best = {
			candidate,
			hashes: matching.some((entry) => entry.hash === null) ? [] : matching.flatMap((entry) => entry.hash === null ? [] : [entry.hash])
		};
	}
	if (best !== null) return {
		kind: "selected",
		selection: best
	};
	if (excluded !== null) return {
		kind: "failed",
		failure: {
			kind: "engine",
			version: excluded.version,
			enginesNode: excluded.enginesNode ?? "*"
		}
	};
	return {
		kind: "failed",
		failure: {
			kind: "nomatch",
			reason: "no published version matches"
		}
	};
}
// ../../node_modules/.pnpm/tar@8.1.12/node_modules/tar/dist/esm/index.min.js
const s = (e) => ArrayBuffer.isView(e) && e[Symbol.toStringTag] === `Uint8Array`, d = new TextDecoder(`utf-8`, { ignoreBOM: !0 }), f = new TextEncoder(), p = (e) => {
	let t = e.length;
	for (let n = 0; n < e.length; n++) {
		let r = e.charCodeAt(n);
		r < 128 || (r < 2048 ? t += 1 : r >= 55296 && r <= 56319 && (e.charCodeAt(n + 1) & 64512) == 56320 ? (t += 2, n++) : t += 2);
	}
	return t;
}, m = (e, t = 0, n = e.length) => {
	let r = ``;
	for (let i = t; i < n; i++) {
		let a = e[i];
		if (a >= 128) return d.decode(e.subarray(t, n));
		r += String.fromCharCode(a);
	}
	return r;
}, h = (e, t, n, r) => {
	let { written: i } = f.encodeInto(e, t.subarray(n, n + r));
	t.fill(0, n + i, n + r);
}, g = (e, t, n) => {
	for (let r = 0; r < e.length; r++) t[n + r] = e.charCodeAt(r);
}, ee = (e, t) => {
	if (Number.isSafeInteger(e)) e < 0 ? ne(e, t) : te(e, t);
	else throw Error(`cannot encode number outside of javascript safe integer range`);
	return t;
}, te = (e, t) => {
	t[0] = 128;
	for (var n = t.length; n > 1; n--) t[n - 1] = e & 255, e = Math.floor(e / 256);
}, ne = (e, t) => {
	t[0] = 255;
	var n = !1;
	e *= -1;
	for (var r = t.length; r > 1; r--) {
		var i = e & 255;
		e = Math.floor(e / 256), n ? t[r - 1] = oe(i) : i === 0 ? t[r - 1] = 0 : (n = !0, t[r - 1] = se(i));
	}
}, re = (e) => {
	let t = e[0], n = t === 128 ? ae(e.subarray(1, e.length)) : t === 255 ? ie(e) : null;
	if (n === null) throw Error(`invalid base256 encoding`);
	if (!Number.isSafeInteger(n)) throw Error(`parsed number outside of javascript safe integer range`);
	return n;
}, ie = (e) => {
	for (var t = e.length, n = 0, r = !1, i = t - 1; i > -1; i--) {
		var a = Number(e[i]), o;
		r ? o = oe(a) : a === 0 ? o = a : (r = !0, o = se(a)), o !== 0 && (n -= o * 256 ** (t - i - 1));
	}
	return n;
}, ae = (e) => {
	for (var t = e.length, n = 0, r = t - 1; r > -1; r--) {
		var i = Number(e[r]);
		i !== 0 && (n += i * 256 ** (t - r - 1));
	}
	return n;
}, oe = (e) => (255 ^ e) & 255, se = (e) => (255 ^ e) + 1 & 255, _ = (e) => {
	let t = e.charCodeAt(0) === 47, n = [];
	for (let r of e.split(`/`)) r !== `` && r !== `.` && (r === `..` ? n.length && n[n.length - 1] !== `..` ? n.pop() : t || n.push(r) : n.push(r));
	let r = n.length && e.charCodeAt(e.length - 1) === 47, i = n.join(`/`) + (r ? `/` : ``);
	return t ? `/` + i : i || (e.endsWith(`/`) ? `./` : `.`);
}, v = (e) => {
	let t = e.length;
	for (; t > 1 && e.charCodeAt(t - 1) === 47;) t--;
	let n = e.lastIndexOf(`/`, t - 1);
	return n === -1 ? `.` : n === 0 ? `/` : n === 1 && e.charCodeAt(0) === 47 ? `//` : e.slice(0, n);
}, le = (e) => {
	let t = e.length;
	for (; t > 0 && e.charCodeAt(t - 1) === 47;) t--;
	return e.slice(e.lastIndexOf(`/`, t - 1) + 1, t);
};
const et = (e) => rt.has(e), rt = /* @__PURE__ */ new Map([
	[`0`, `File`],
	[``, `OldFile`],
	[`1`, `Link`],
	[`2`, `SymbolicLink`],
	[`3`, `CharacterDevice`],
	[`4`, `BlockDevice`],
	[`5`, `Directory`],
	[`6`, `FIFO`],
	[`7`, `ContiguousFile`],
	[`g`, `GlobalExtendedHeader`],
	[`x`, `ExtendedHeader`],
	[`A`, `SolarisACL`],
	[`D`, `GNUDumpDir`],
	[`I`, `Inode`],
	[`K`, `NextFileHasLongLinkpath`],
	[`L`, `NextFileHasLongPath`],
	[`M`, `ContinuationFile`],
	[`N`, `OldGnuLongPath`],
	[`S`, `SparseFile`],
	[`V`, `TapeVolumeHeader`],
	[`X`, `OldExtendedHeader`]
]), it = new Map(Array.from(rt).map((e) => [e[1], e[0]])), at = (e) => e === void 0 || e < 0 ? void 0 : e;
var x = class {
	cksumValid = !1;
	needPax = !1;
	nullBlock = !1;
	block;
	path;
	mode;
	uid;
	gid;
	size;
	cksum;
	#e = `Unsupported`;
	linkpath;
	uname;
	gname;
	devmaj = 0;
	devmin = 0;
	atime;
	ctime;
	mtime;
	charset;
	comment;
	sparse;
	constructor(e, t = 0, n, r) {
		s(e) ? this.decode(e, t || 0, n, r) : e && this.#t(e);
	}
	decode(e, t, n, r) {
		if (t ||= 0, !e || !(e.length >= t + 512)) throw Error(`need 512 bytes for header`);
		let i = S(e, t + 156, 1), a = /^[xgXLK]$/.test(i), o = a ? void 0 : n, s = a ? void 0 : r;
		if (this.path = o?.path ?? S(e, t, 100), this.mode = o?.mode ?? s?.mode ?? C(e, t + 100, 8), this.uid = o?.uid ?? s?.uid ?? C(e, t + 108, 8), this.gid = o?.gid ?? s?.gid ?? C(e, t + 116, 8), this.size = at(o?.size ?? ut(e, t + 124)), this.mtime = o?.mtime ?? s?.mtime ?? st(e, t + 136, 12), this.cksum = dt(e, t + 148), s && this.#t(s, !0), o && this.#t(o), et(i) && (this.#e = i || `0`), this.#e === `5` && (this.size = 0), this.#e === `0` && this.path.slice(-1) === `/` && (this.#e = `5`), this.linkpath = S(e, t + 157, 100), m(e, t + 257, t + 263) === `ustar\0`) {
			if (this.uname = o?.uname ?? s?.uname ?? S(e, t + 265, 32), this.gname = o?.gname ?? s?.gname ?? S(e, t + 297, 32), this.devmaj = o?.devmaj ?? s?.devmaj ?? C(e, t + 329, 8) ?? 0, this.devmin = o?.devmin ?? s?.devmin ?? C(e, t + 337, 8) ?? 0, e[t + 475] !== 0) {
				let n = S(e, t + 345, 155);
				n && (this.path = n + `/` + this.path);
			} else {
				let i = S(e, t + 345, 130);
				i && (this.path = i + `/` + this.path), this.atime = n?.atime ?? r?.atime ?? st(e, t + 476, 12), this.ctime = n?.ctime ?? r?.ctime ?? st(e, t + 488, 12);
			}
		}
		let c = 256, l = 0;
		for (let n = t; n < t + 148; n++) c += e[n], l += e[n] >> 7;
		for (let n = t + 156; n < t + 512; n++) c += e[n], l += e[n] >> 7;
		this.cksumValid = c === this.cksum || c - 256 * l === this.cksum, this.cksum === void 0 && c === 256 && (this.nullBlock = !0);
	}
	#t(e, t = !1) {
		Object.assign(this, Object.fromEntries(Object.entries(e).filter(([e, n]) => !(n == null || e === `size` && (t || Number(n) < 0) || e === `path` && t || e === `linkpath` && t || e === `global`))));
	}
	encode(e, t = 0) {
		if (e ||= this.block = /* @__PURE__ */ new Uint8Array(512), this.#e === `Unsupported` && (this.#e = `0`), !(e.length >= t + 512)) throw Error(`need 512 bytes for header`);
		let n = this.ctime || this.atime ? 130 : 155, r = ot(this.path || ``, n), i = r[0], a = r[1];
		this.needPax = !!r[2], this.needPax = T(e, t, 100, i) || this.needPax, this.needPax = w(e, t + 100, 8, this.mode) || this.needPax, this.needPax = w(e, t + 108, 8, this.uid) || this.needPax, this.needPax = w(e, t + 116, 8, this.gid) || this.needPax, this.needPax = w(e, t + 124, 12, this.size) || this.needPax, this.needPax = cn(e, t + 136, 12, this.mtime) || this.needPax, e[t + 156] = Number(this.#e.codePointAt(0)), this.needPax = T(e, t + 157, 100, this.linkpath) || this.needPax, g(`ustar\x0000`, e, t + 257), this.needPax = T(e, t + 265, 32, this.uname) || this.needPax, this.needPax = T(e, t + 297, 32, this.gname) || this.needPax, this.needPax = w(e, t + 329, 8, this.devmaj) || this.needPax, this.needPax = w(e, t + 337, 8, this.devmin) || this.needPax, this.needPax = T(e, t + 345, n, a) || this.needPax, e[t + 475] === 0 ? (this.needPax = T(e, t + 345, 130, a) || this.needPax, this.needPax = cn(e, t + 476, 12, this.atime) || this.needPax, this.needPax = cn(e, t + 488, 12, this.ctime) || this.needPax) : this.needPax = T(e, t + 345, 155, a) || this.needPax;
		let o = 256;
		for (let n = t; n < t + 148; n++) o += e[n];
		for (let n = t + 156; n < t + 512; n++) o += e[n];
		return this.cksum = o, w(e, t + 148, 8, this.cksum), this.cksumValid = !0, this.needPax;
	}
	get type() {
		return this.#e === `Unsupported` ? this.#e : rt.get(this.#e);
	}
	get typeKey() {
		return this.#e;
	}
	set type(e) {
		let t = String(it.get(e));
		if (et(t) || t === `Unsupported`) this.#e = t;
		else if (et(e)) this.#e = e;
		else throw TypeError(`invalid entry type: ` + e);
	}
};
const ot = (e, t) => {
	if (p(e) < 100) return [
		e,
		``,
		!1
	];
	let n = e.charAt(0) === `/` ? `/` : `.`, r = v(e), i = le(e), a = !0;
	do {
		if (r.length <= t && p(r) <= t) {
			if (!a) {
				let t = r.length, n = e.length;
				for (; e.charCodeAt(t) === 47;) t++;
				for (; n > t && e.charCodeAt(n - 1) === 47;) n--;
				i = _(e.slice(t, n));
			}
			return p(i) <= 100 ? [
				i,
				r,
				!1
			] : [
				i.slice(0, 99),
				r,
				!0
			];
		}
		r = v(r), a = !1;
	} while (r !== n);
	return [
		e.slice(0, 99),
		``,
		!0
	];
}, S = (e, t, n) => {
	let r = t, i = Math.min(t + n, e.length);
	for (; r < i && e[r] !== 0;) r++;
	return m(e, t, r);
}, st = (e, t, n) => ct(C(e, t, n)), ct = (e) => e === void 0 ? void 0 : /* @__PURE__ */ new Date(e * 1e3), C = (e, t, n) => Number(e[t]) & 128 ? lt(e.subarray(t, t + n)) : nn(e, t, n), lt = (e) => {
	try {
		return re(e);
	} catch {}
}, ut = (e, t) => {
	if (Number(e[t]) & 128) return C(e, t, 12);
	let n = Math.min(t + 12, e.length), r = t;
	for (; r < n && e[r] === 32;) r++;
	let i = 0, a = 0;
	for (; r < n && (a = e[r] - 48) >= 0 && a < 8;) i = i * 8 + a, r++;
	for (; r < n && e[r] === 32;) r++;
	for (; r < n;) if (e[r++] !== 0) return;
	return i;
}, dt = (e, t) => {
	let n = Math.min(t + 8, e.length), r = t;
	for (; r < n && en(e[r]);) r++;
	let i = r, a = 0, o = 0;
	for (; r < n && (o = e[r] - 48) >= 0 && o < 8;) a = a * 8 + o, r++;
	if (r !== i) return r === n || e[r] === 0 || en(e[r]) ? a : void 0;
}, en = (e) => e === 32 || e >= 9 && e <= 13, tn = (e) => isNaN(e) ? void 0 : e, nn = (e, t, n) => {
	let r = Number(e[t]) - 48;
	if (!(r >= 0 && r < 8)) return tn(parseInt(S(e, t, n).trim(), 8));
	let i = Math.min(t + n, e.length), a = 0, o = t;
	for (; o < i && (r = e[o] - 48) >= 0 && r < 8;) a = a * 8 + r, o++;
	return a;
}, rn = {
	12: 8589934591,
	8: 2097151
}, w = (e, t, n, r) => r === void 0 ? !1 : r > rn[n] || r < 0 ? (ee(r, e.subarray(t, t + n)), !0) : (an(e, t, n, r), !1), an = (e, t, n, r) => g(on(r, n), e, t), on = (e, t) => sn(Math.floor(e).toString(8), t), sn = (e, t) => (e.length === t - 1 ? e : `0`.repeat(t - e.length - 2) + e + ` `) + `\0`, cn = (e, t, n, r) => r !== void 0 && w(e, t, n, Math.floor(r.getTime() / 1e3)), T = (e, t, n, r) => r !== void 0 && (h(r, e, t, n), r.length !== p(r) || r.length > n), ln = /^\d+$/;
var un = class e {
	atime;
	mtime;
	ctime;
	charset;
	comment;
	gid;
	uid;
	gname;
	uname;
	linkpath;
	dev;
	ino;
	nlink;
	path;
	size;
	mode;
	sparse;
	global;
	constructor(e, t = !1) {
		this.atime = e.atime, this.charset = e.charset, this.comment = e.comment, this.ctime = e.ctime, this.dev = e.dev, this.gid = e.gid, this.global = t, this.gname = e.gname, this.ino = e.ino, this.linkpath = e.linkpath, this.mtime = e.mtime, this.nlink = e.nlink, this.path = e.path, this.size = e.size, this.sparse = e.sparse, this.uid = e.uid, this.uname = e.uname;
	}
	encode() {
		let e = this.encodeBody();
		if (e === ``) return /* @__PURE__ */ new Uint8Array();
		let t = p(e), n = 512 * Math.ceil(1 + t / 512), r = new Uint8Array(n);
		return new x({
			path: (`PaxHeader/` + le(this.path ?? ``)).slice(0, 99),
			mode: this.mode || 420,
			uid: this.uid,
			gid: this.gid,
			size: t,
			mtime: this.mtime,
			type: this.global ? `GlobalExtendedHeader` : `ExtendedHeader`,
			linkpath: ``,
			uname: this.uname || ``,
			gname: this.gname || ``,
			devmaj: 0,
			devmin: 0,
			atime: this.atime,
			ctime: this.ctime
		}).encode(r), h(e, r, 512, t), r;
	}
	encodeBody() {
		return this.encodeField(`path`) + this.encodeField(`ctime`) + this.encodeField(`atime`) + this.encodeField(`dev`) + this.encodeField(`ino`) + this.encodeField(`nlink`) + this.encodeField(`charset`) + this.encodeField(`comment`) + this.encodeField(`gid`) + this.encodeField(`gname`) + this.encodeField(`linkpath`) + this.encodeField(`mtime`) + this.encodeField(`size`) + this.encodeField(`uid`) + this.encodeField(`uname`);
	}
	encodeField(e) {
		if (this[e] === void 0) return ``;
		let t = this[e], n = typeof t == `object` ? t.getTime() / 1e3 : t, r = ` ` + (e === `dev` || e === `ino` || e === `nlink` ? `SCHILY.` : ``) + e + `=` + n + `
`, i = p(r), a = Math.floor(Math.log(i) / Math.log(10)) + 1;
		return i + a >= 10 ** a && (a += 1), a + i + r;
	}
	static parse(t, n, r = !1) {
		return e.parseBytes(new TextEncoder().encode(t), n, r);
	}
	static parseBytes(t, n, r = !1) {
		return new e(dn(er(t), n), r);
	}
};
const dn = (e, t) => t ? Object.assign({}, t, e) : e, er = (e) => {
	let t = Object.create(null), n = 0;
	for (; n < e.length && e[n] !== 0;) {
		let r = n;
		for (; r < e.length && e[r] >= 48 && e[r] <= 57;) r++;
		let i = n + Number(m(e, n, r));
		if (r === n || e[r] !== 32 || e[r + 1] === 32 || e[r + 1] === 9 || i <= r + 1 || i > e.length || e[i - 1] !== 10) throw Error(`invalid PAX record`);
		tr(t, m(e, r + 1, i - 1)), n = i;
	}
	return t;
}, tr = (e, t) => {
	let n = t.split(`=`);
	if (n.length === 1) throw Error(`invalid PAX record`);
	let r = n.shift();
	if (!r) return e;
	let i = r.replace(/^SCHILY\.(dev|ino|nlink)/, `$1`);
	i.startsWith(`GNU.sparse.`) && (e.sparse = !0);
	let a = n.join(`=`), o = a.indexOf(`\0`), s = o === -1 ? a : a.slice(0, o);
	switch (i) {
		case `path`:
		case `linkpath`:
		case `type`:
		case `charset`:
		case `comment`:
		case `gname`:
		case `uname`:
			e[i] = s;
			break;
		case `ctime`:
		case `atime`:
		case `mtime`:
			let t = /* @__PURE__ */ new Date(Number(s) * 1e3);
			isNaN(t.getTime()) || (e[i] = t);
			break;
		case `size`:
			if (!ln.test(a) || !Number.isSafeInteger(+a)) throw Error(`invalid PAX size`);
			e[i] = +a;
			break;
		case `gid`:
		case `uid`:
		case `dev`:
		case `ino`:
		case `nlink`:
		case `mode`:
			if (!ln.test(s.trim())) break;
			let n = +s;
			if (!Number.isSafeInteger(n)) break;
			e[i] = n;
	}
	return e;
}, k = (e, t) => Object.assign(Object.create(null), e, t), rr = /* @__PURE__ */ new Set([
	`File`,
	`OldFile`,
	`ContiguousFile`
]), ir = /* @__PURE__ */ new Set([
	`File`,
	`OldFile`,
	`Link`,
	`SymbolicLink`,
	`CharacterDevice`,
	`BlockDevice`,
	`Directory`,
	`FIFO`,
	`ContiguousFile`,
	`GNUDumpDir`,
	`SparseFile`
]), j = (e) => e.replaceAll(`\\`, `/`);
var M = class {
	header;
	extended;
	globalExtended;
	type;
	path;
	mode;
	uid;
	gid;
	uname;
	gname;
	size;
	mtime;
	atime;
	ctime;
	linkpath;
	devmaj;
	devmin;
	dev;
	ino;
	nlink;
	absolute;
	ignore;
	invalid = !1;
	unsupported = !1;
	constructor(e, t, n, r = !1) {
		if (!e.path) throw Error(`no path provided for tar.ReadEntry`);
		this.header = e, this.extended = t, this.globalExtended = n, this.type = e.sparse && rr.has(e.type) ? `SparseFile` : e.type, this.ignore = !ir.has(this.type), this.path = r ? j(e.path) : e.path, this.mode = e.mode && e.mode & 4095, this.uid = e.uid, this.gid = e.gid, this.uname = e.uname, this.gname = e.gname, this.size = e.size ?? 0, this.mtime = e.mtime, this.atime = e.atime, this.ctime = e.ctime;
		let i = this.type === `Link` || this.type === `SymbolicLink`;
		this.linkpath = i && e.linkpath ? r ? j(e.linkpath) : e.linkpath : void 0, this.devmaj = e.devmaj, this.devmin = e.devmin, n && this.#e(n), t && (this.#e(t), t.path != null && (this.path = r ? j(t.path) : t.path), i && t.linkpath != null && (this.linkpath = r ? j(t.linkpath) : t.linkpath));
	}
	#e(e) {
		e.uid != null && (this.uid = e.uid), e.gid != null && (this.gid = e.gid), e.uname != null && (this.uname = e.uname), e.gname != null && (this.gname = e.gname), e.mtime != null && (this.mtime = e.mtime), e.atime != null && (this.atime = e.atime), e.ctime != null && (this.ctime = e.ctime), e.dev != null && (this.dev = e.dev), e.ino != null && (this.ino = e.ino), e.nlink != null && (this.nlink = e.nlink);
	}
};
new TextDecoder();
const ur = (e, t, n, r) => (e.file && (r.file = e.file), r.code = typeof n == `object` && n.code || t, r.tarCode = t, r), dr = (e, t, n, r = {}) => Object.assign(typeof n == `object` ? n : /* @__PURE__ */ Error(`${t}: ${n}`), ur(e, t, n, r)), N = (e, t, n, r = {}) => {
	let i = Object.hasOwn(r, `recoverable`) && r.recoverable === !1;
	if (e.strict || i) throw dr(e, t, n, r);
	ur(e, t, n, r), typeof n == `object` && (r = Object.assign(n, r), n = n.message), e.onwarn?.(t, n, r);
}, ei = { type: `entryEnd` }, ti = { type: `end` }, ni = /* @__PURE__ */ new Set([
	`ExtendedHeader`,
	`OldExtendedHeader`,
	`GlobalExtendedHeader`,
	`NextFileHasLongPath`,
	`NextFileHasLongLinkpath`
]), ri = /* @__PURE__ */ new Set([
	`Link`,
	`SymbolicLink`,
	`CharacterDevice`,
	`BlockDevice`,
	`FIFO`,
	`TapeVolumeHeader`
]), ii = (e, t, n) => {
	for (let r = 0; r < n; r++) if (!e[t + r * 24] || !e[t + r * 24 + 12]) return !1;
	return !0;
}, ai = (e) => {
	let t = e.indexOf(0);
	return m(e, 0, t === -1 ? e.length : t);
};
var P = class {
	maxMetaEntrySize;
	position = 0;
	offset = 0;
	#e;
	#t;
	#n;
	#r = [];
	#i;
	#a = 0;
	#o;
	#s = 0;
	#c = 0;
	#l;
	#u;
	#d;
	#f = 0;
	#p = 0;
	#m = 0;
	#h;
	#g;
	#_;
	#v;
	#y;
	#b = !1;
	#x;
	#S = !1;
	#C = !1;
	#w = 0;
	constructor(e = {}, t) {
		e = this.#e = k(e), this.maxMetaEntrySize = e.maxMetaEntrySize || 1048576, this.#t = e.filter;
		let n = e.platform === `win32`;
		this.#n = t ?? ((e, t, r) => new M(e, t, r, n));
	}
	warn(e, t, n) {
		N(this.#e, e, t, n);
	}
	push(e) {
		this.#b || this.#r.push(e);
	}
	end() {
		this.#b = !0;
	}
	get bodyRemain() {
		let e = this.#i, t = this.#c;
		return t !== 2 && t !== 3 || this.#r.length || e && this.#a < e.length ? 0 : this.#m;
	}
	skipBody() {
		this.#C = this.#c === 2, this.offset += this.#m, this.#p = this.#m = 0, this.#T();
	}
	next() {
		if (this.#C) return this.#C = !1, ei;
		for (;;) {
			let e = this.#i, t = this.#a;
			if (!e || t === e.length) {
				if (e = this.#i = this.#r.shift(), t = this.#a = 0, !e) {
					if (!this.#b || this.#w === 2) return;
					let e = this.#E();
					if (e) return e;
				}
				continue;
			}
			let n = e.length - t, r = this.#c;
			if (r <= 1) {
				let r;
				if (this.#s === 0 && n >= 512) this.#a = t + 512, r = this.#D(e, t);
				else {
					let i = this.#o ??= /* @__PURE__ */ new Uint8Array(512), a = Math.min(512 - this.#s, n);
					if (i.set(e.subarray(t, t + a), this.#s), this.#a = t + a, this.#s += a, this.#s < 512) continue;
					this.#s = 0, r = this.#D(i, 0);
				}
				if (r) return r;
				continue;
			}
			let i = this.#m, a = n < i ? n : i, o = this.#p, s = a < o ? a : o;
			this.#a = t + a, this.offset += a, this.#m = i - a, this.#p = o - s;
			let c = a === i;
			if (r === 4) {
				let n = this.#d;
				n.set(e.subarray(t, t + s), this.#f), this.#f += s, c && (this.#T(), this.#j(n));
			} else if (c && this.#T(), r !== 3) {
				if (s === 0) {
					if (c) return ei;
				} else return this.#C = c, {
					type: `body`,
					data: s === e.length ? e : e.subarray(t, t + s)
				};
			}
		}
	}
	#T() {
		let e = this.#l;
		e && (this.position = this.offset, this.#l = void 0), !e?.invalid && !this.#S && (this.#x = !0), this.#S = !1, this.#c = 1;
	}
	#E() {
		let e = this.#c;
		if (e > 1) {
			let t = this.#l, n = (512 - this.#m % 512) % 512, r = this.#m + n;
			this.#l = void 0, this.#d = void 0, this.#c = 1, !t?.invalid && !this.#S && (this.#x = !0), this.#S = !1, this.#C = e === 2, this.warn(`TAR_BAD_ARCHIVE`, `Truncated input (needed ${r} more bytes, only ${n} available)`, {
				entry: t,
				header: this.#u
			});
		} else {
			if (this.#C) return this.#C = !1, ei;
			if (this.#y) this.#y = void 0, this.warn(`TAR_BAD_ARCHIVE`, `Truncated input (in the extension blocks of a GNU sparse header)`, { header: this.#u });
			else return this.#w === 0 && (this.#w = 1, e === 0 || this.#x === !1) && this.warn(`TAR_BAD_ARCHIVE`, `Unrecognized archive format`), this.#w = 2, ti;
		}
	}
	#D(e, t) {
		this.offset += 512, this.#x === void 0 && (this.#x = !1);
		let n = this.#y;
		if (n) {
			let r = this.#u;
			if (!e[t + 504]) return this.#y = void 0, this.#O(r, n.ex);
			ii(e, t, 21) || this.#A(`GNU sparse extension block with an unused extent`, r);
			return;
		}
		let r = this.#h, i = this.#g, a = this.#_;
		(i !== void 0 || a !== void 0) && (r = Object.assign(Object.create(null), r), r.path ??= i, r.linkpath ??= a);
		let o = new x(e, t, r, this.#v);
		if (o.nullBlock) {
			this.#b = !0, this.#i = void 0, this.#r.length = 0, this.#s = 0, this.#c = 1;
			return;
		}
		let s = o.type, c = ni.has(s);
		if (!o.cksumValid) {
			this.#k(o, `checksum failure`, !1);
			return;
		}
		let l = m(e, t + 257, t + 265);
		e[t + 345] && l.startsWith(`ustar`) && l[5] !== `\0` && l !== `ustar  \0` && this.#A(`prefix with an unknown ustar magic`, o);
		let u = o.size;
		u === void 0 && this.#A(`invalid size`, o), (u && ri.has(s) || s === `Directory` && r?.size) && this.#A(`${s} entry with a body`, o), u && !c && s !== `GNUDumpDir` && o.path?.endsWith(`/`) && this.#A(`entry with a body and a directory name`, o);
		let d = !1;
		if (e[t + 482]) {
			let n = l === `ustar  \0`;
			s === `SparseFile` ? (n && ii(e, t + 386, 4) || this.#A(`GNU sparse extension without the GNU magic and 4 extents`, o), d = !0) : n && e[t + 386] && this.#A(`GNU sparse extension in a ${s} header`, o);
		}
		if (!o.path && !c) d && this.#A(`path is required`, o), this.#k(o, `path is required`, !0);
		else if ((s === `Link` || s === `SymbolicLink`) && !(r?.linkpath ?? o.linkpath)) this.#k(o, `linkpath required`, !0);
		else if (this.#u = o, this.#p = u, this.#m = 512 * Math.ceil(u / 512), u || (this.#x = !0), c) u > this.maxMetaEntrySize && this.#A(`${s} entry larger than maxMetaEntrySize`, o), (s === `NextFileHasLongPath` ? i !== void 0 : s === `NextFileHasLongLinkpath` ? a !== void 0 : s !== `GlobalExtendedHeader` && this.#h) && this.#A(`two ${s} entries for one entry`, o), this.#h && s.startsWith(`NextFile`) && this.#A(`${s} entry after a PAX header`, o), u > 0 && (this.#d = new Uint8Array(u), this.#f = 0, this.#c = 4);
		else if (d) this.#y = { ex: r };
		else return this.#O(o, r);
	}
	#O(e, t) {
		let n = e.size;
		this.#h = this.#g = this.#_ = void 0;
		let r = this.#n(e, t, this.#v);
		return !r.ignore && this.#t && !this.#t(r.path, r) && (r.ignore = !0), n ? (this.#l = r, this.#c = r.ignore ? 3 : 2) : (this.#c = 1, this.position = this.offset, this.#C = !r.ignore), {
			type: `entry`,
			entry: r
		};
	}
	#k(e, t, n) {
		this.#h = this.#g = this.#_ = void 0;
		let r = n ? e.size : 0;
		r && (this.#u = e, this.#p = r, this.#m = 512 * Math.ceil(r / 512), this.#c = 3, this.#S = !0), this.warn(`TAR_ENTRY_INVALID`, t, { header: e });
	}
	#A(e, t) {
		throw this.#b = !0, this.#i = this.#d = void 0, this.#r.length = 0, this.#s = 0, this.#c = 1, this.#w = 2, dr(this.#e, `TAR_BAD_ARCHIVE`, e, {
			header: t,
			recoverable: !1
		});
	}
	#j(e) {
		let t = this.#u, n = t.type;
		if (n === `NextFileHasLongPath`) {
			this.#g = ai(e);
			return;
		}
		if (n === `NextFileHasLongLinkpath`) {
			this.#_ = ai(e);
			return;
		}
		let r = n === `GlobalExtendedHeader`, i;
		try {
			i = un.parseBytes(e, r ? this.#v : void 0, r);
		} catch (e) {
			this.#A(e.message, t);
		}
		r ? ((i.size !== void 0 || i.path !== void 0 || i.linkpath !== void 0) && this.#A(`size or path in a global PAX header`, t), this.#v = i) : ((i.path !== void 0 && this.#g !== void 0 || i.linkpath !== void 0 && this.#_ !== void 0) && this.#A(`PAX name after a GNU long name`, t), this.#h = i);
	}
};
const no = [
	`|`,
	`<`,
	`>`,
	`?`,
	`:`
], ro = no.map((e) => String.fromCodePoint(61440 + Number(e.codePointAt(0))));
new Map(no.map((e, t) => [e, ro[t]]));
new Map(ro.map((e, t) => [e, no[t]]));
new TextEncoder();
const Y = 65536, X = (e, t = !1, n) => {
	let r, i, a = !1, o = !1, s, c, l = t ? new Uint8Array(Y) : void 0, u = 0, d = (t) => new Promise((n) => {
		s = n, e.write(t, () => n());
	}), f = async (e) => {
		u && await d(e.subarray(0, u)), u = 0;
	}, p = () => {
		o = !0, s?.(), c?.();
	}, m = () => {
		p(), e.destroy();
	};
	return e.pause(), e.on(`data`, (t) => {
		o || (n?.(t), n = void 0, a = !1, e.pause(), r.enqueue(t));
	}), e.on(`end`, () => {
		o || r.close();
	}), e.on(`error`, (e) => {
		r.error(e), i.error(e), p();
	}), e.on(`close`, p), {
		readable: new ReadableStream({
			start: (e) => {
				r = e;
			},
			pull: () => {
				a = !0, c?.(), e.resume();
			},
			cancel: (e) => {
				i.error(e), m();
			}
		}, { highWaterMark: 0 }),
		writable: new WritableStream({
			start: (e) => {
				i = e;
				let { signal: t } = e;
				t.addEventListener(`abort`, () => {
					r.error(t.reason), m();
				});
			},
			write: async (e) => {
				l ? (u + e.length > Y && await f(l), e.length > Y ? await d(e) : (l.set(e, u), u += e.length)) : await d(e), !a && !o && await new Promise((e) => c = e);
			},
			close: async () => {
				l && await f(l), await new Promise((t) => {
					s = t, e.end();
				});
			}
		})
	};
}, sm = (e) => e >= node_buffer.constants.MAX_LENGTH ? {} : { maxOutputLength: Math.max(1, Math.floor(e)) }, cm = (e, t, n, r, i) => ({
	...e,
	decompress: () => X(n({ chunkSize: Y })),
	compress: (e) => X(t(e), !0),
	decompressSync: (e, { maxOutputLength: t }) => {
		try {
			return i(e, sm(t));
		} catch (e) {
			throw e?.code === `ERR_BUFFER_TOO_LARGE` ? Error(`max decompression ratio exceeded: the output is larger than ${t} bytes`) : e;
		}
	},
	compressSync: r
}), lm = (e) => {
	e[9] = 255;
}, um = (e = node_zlib) => {
	let { createBrotliCompress: t, createBrotliDecompress: n, brotliCompressSync: r, brotliDecompressSync: a, createZstdCompress: o, createZstdDecompress: s, zstdCompressSync: c, zstdDecompressSync: l } = e, u = [{
		...cm({
			name: `gzip`,
			headLength: 2,
			detect: (e) => e[0] === 31 && e[1] === 139
		}, e.createGzip, e.createGunzip, e.gzipSync, e.gunzipSync),
		compress: ({ portable: t, ...n } = {}) => X(e.createGzip(n), !0, t ? lm : void 0),
		compressSync: (t, { portable: n, ...r } = {}) => {
			let i = e.gzipSync(t, r);
			return n && lm(i), i;
		}
	}];
	return t && n && r && a && u.push(cm({
		name: `brotli`,
		headLength: 0,
		detect: () => !1,
		extensions: [`.tar.br`, `.tbr`]
	}, t, n, r, a)), o && s && c && l && u.push(cm({
		name: `zstd`,
		headLength: 4,
		detect: (e) => e[0] === 40 && e[1] === 181 && e[2] === 47 && e[3] === 253
	}, o, s, c, l)), u;
};
process.platform;
um();
// src/install/verify.ts
/** Every digest a spec or the registry may ask for, in one pass over the file. */
async function fileDigests(file) {
	const sha512 = (0, node_crypto.createHash)("sha512");
	const sha256 = (0, node_crypto.createHash)("sha256");
	const sha224 = (0, node_crypto.createHash)("sha224");
	await (0, node_stream_promises.pipeline)((0, node_fs.createReadStream)(file), new node_stream.Transform({ transform(chunk, _encoding, callback) {
		sha512.update(chunk);
		sha256.update(chunk);
		sha224.update(chunk);
		callback();
	} }));
	const sha512Digest = sha512.digest();
	return {
		sha512: `sha512-${sha512Digest.toString("base64")}`,
		sha512hex: sha512Digest.toString("hex"),
		sha256hex: sha256.digest("hex"),
		sha224hex: sha224.digest("hex")
	};
}
function integrityFailure(expected, actual, detail) {
	return new require_messages.NpmVmError("M-INTEGRITY", require_messages.EXIT.verification, require_messages.integrityMessage(expected, actual, detail));
}
/** The tarball must match the registry's integrity and, when the project pins hashes, one of them (spec SEC-2). */
function checkIntegrity(digests, integrity, hashes) {
	if (digests.sha512 !== integrity.trim()) throw integrityFailure(integrity, digests.sha512, "the tarball does not match the registry integrity");
	if (hashes.length === 0) return;
	const actual = {
		sha512: digests.sha512hex,
		sha256: digests.sha256hex,
		sha224: digests.sha224hex
	};
	if (!hashes.some((hash) => actual[hash.algorithm] === hash.hex)) {
		const [first] = hashes;
		throw integrityFailure(`${first.algorithm}.${first.hex}`, `${first.algorithm}.${actual[first.algorithm]}`, "the tarball does not match the pinned hash");
	}
}
/**
* Checks the registry signatures over `name@version:integrity` against the pinned keyring (spec SEC-1).
* Returns the key id that verified; throws M-KEY for an unknown key and M-UNSIGNED when no signature is usable.
*/
async function verifySignatures(input) {
	if (input.signatures.length === 0) {
		if (input.pinned) return null;
		throw new require_messages.NpmVmError("M-UNSIGNED", require_messages.EXIT.verification, require_messages.unsignedMessage(input.registry, input.version));
	}
	const payload = Buffer.from(`${input.name}@${input.version}:${input.integrity}`, "utf8");
	let unknown = null;
	for (const signature of input.signatures) {
		const key = input.keys.find((entry) => entry.keyid === signature.keyid);
		if (key === void 0) {
			unknown ??= signature.keyid;
			continue;
		}
		if (key.revoked === true || !await keyCurrent(key, input.publishedAt)) continue;
		const publicKey = (0, node_crypto.createPublicKey)({
			key: Buffer.from(key.key, "base64"),
			format: "der",
			type: "spki"
		});
		if ((0, node_crypto.verify)("sha256", payload, publicKey, Buffer.from(signature.sig, "base64"))) return key.keyid;
	}
	if (unknown !== null) throw new require_messages.NpmVmError("M-KEY", require_messages.EXIT.verification, require_messages.keyMessage(unknown));
	throw new require_messages.NpmVmError("M-UNSIGNED", require_messages.EXIT.verification, require_messages.unsignedMessage(input.registry, input.version));
}
/** An expired key still vouches for versions published before it expired; an unknown time fails closed. */
async function keyCurrent(key, publishedAt) {
	if (key.expires === null) return true;
	const published = await publishedAt();
	return published !== null && Date.parse(published) < Date.parse(key.expires);
}
const DEFAULT_LIMITS = {
	maxEntries: 1e4,
	maxBytes: 268435456
};
function unsafe(detail) {
	return integrityFailure("a safe npm tarball", "an unsafe entry", detail);
}
/** The destination-relative path of a tarball entry, or a thrown M-INTEGRITY for anything outside `package/` (spec SEC-3). */
function entryRelativePath(path) {
	if (path.includes("\\") || [...path].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) throw unsafe(`entry name contains a control character or backslash: ${JSON.stringify(path)}`);
	if (path.startsWith("/") || /^[A-Za-z]:/.test(path)) throw unsafe(`absolute entry name: ${path}`);
	const segments = path.split("/").filter((segment) => segment !== "" && segment !== ".");
	if (segments.includes("..")) throw unsafe(`entry name climbs out of the archive: ${path}`);
	if (segments[0] !== "package") throw unsafe(`entry outside package/: ${path}`);
	return segments.length === 1 ? "" : node_path.posix.join(...segments.slice(1));
}
/**
* Extracts regular files and directories under `package/` into `dest`, rejecting everything else (spec SEC-3).
* Modes are `0644` or `0755` by the owner exec bit; ownership and extended attributes are ignored.
*/
async function safeExtract(tarball, dest, limits = DEFAULT_LIMITS) {
	let entries = 0;
	let bytes = 0;
	let decompressed = 0;
	let dataEnd = 0;
	let file;
	const parser = new P({ strict: true });
	const drain = async () => {
		for (let event = parser.next(); event !== void 0; event = parser.next()) if (event.type === "entry" && !event.entry.ignore) {
			entries += 1;
			bytes += event.entry.size;
			if (entries > limits.maxEntries) throw unsafe(`more than ${limits.maxEntries} entries`);
			if (bytes > limits.maxBytes) throw unsafe(`more than ${limits.maxBytes} bytes`);
			file = await openEntry(event.entry, dest);
		} else if (event.type === "body") await file?.writeFile(event.data);
		else if (event.type === "entryEnd") {
			await file?.close();
			file = void 0;
		}
	};
	const unzipped = (0, node_stream.pipeline)((0, node_fs.createReadStream)(tarball), (0, node_zlib.createGunzip)(), () => void 0);
	try {
		for await (const chunk of unzipped) {
			const last = chunk.findLastIndex((byte) => byte !== 0);
			if (last !== -1) dataEnd = decompressed + last + 1;
			decompressed += chunk.length;
			if (decompressed > limits.maxBytes) throw unsafe(`more than ${limits.maxBytes} bytes after decompression`);
			parser.push(chunk);
			await drain();
		}
		parser.end();
		await drain();
		if (dataEnd > parser.position) throw unsafe("data after the end of the archive");
	} catch (error) {
		throw error instanceof require_messages.NpmVmError ? error : unsafe(`cannot read the tarball: ${error.message}`);
	} finally {
		unzipped.destroy();
		await file?.close();
	}
}
/** Creates the directory or opens the file an entry describes; throws M-INTEGRITY for any other type. */
async function openEntry(entry, dest) {
	const relative = entryRelativePath(entry.path);
	const target = relative === "" ? dest : (0, node_path.join)(dest, relative);
	if (entry.type === "Directory") {
		(0, node_fs.mkdirSync)(target, {
			recursive: true,
			mode: 493
		});
		return;
	}
	if (entry.type !== "File" || relative === "") throw unsafe(`${entry.type} entry: ${entry.path}`);
	(0, node_fs.mkdirSync)((0, node_path.dirname)(target), {
		recursive: true,
		mode: 493
	});
	return (0, node_fs_promises.open)(target, "w", ((entry.mode ?? 420) & 64) === 0 ? 420 : 493);
}
const VERIFIED_FILE = ".verified";
function writeVerified(dir, verified) {
	(0, node_fs.writeFileSync)((0, node_path.join)(dir, VERIFIED_FILE), JSON.stringify(verified), { mode: 384 });
}
function readVerified(dir) {
	try {
		const parsed = JSON.parse((0, node_fs.readFileSync)((0, node_path.join)(dir, VERIFIED_FILE), "utf8"));
		if (typeof parsed.version !== "string" || typeof parsed.integrity !== "string") return null;
		if (typeof parsed.sha256 !== "string" || typeof parsed.sha224 !== "string") return null;
		return {
			version: parsed.version,
			integrity: parsed.integrity,
			keyid: typeof parsed.keyid === "string" ? parsed.keyid : null,
			sha256: parsed.sha256,
			sha224: parsed.sha224,
			verifiedAt: typeof parsed.verifiedAt === "string" ? parsed.verifiedAt : ""
		};
	} catch {
		return null;
	}
}
/** `<version>-<16 hex of the integrity>`: two registries serving different bytes get two entries (spec SEC-4). */
function entryName(version, integrity) {
	const hex = sriHex(integrity);
	if (hex === null) throw new Error(`not a sha512 integrity: ${integrity}`);
	return `${version}-${hex.slice(0, 16)}`;
}
/** Where verified entries are staged before the rename into `npm/`: same filesystem, so the rename stays atomic. */
function stagingDir(cacheRoot) {
	return (0, node_path.join)(cacheRoot, "staging");
}
function canonicalEntry(cacheRoot, version, integrity) {
	return (0, node_path.join)(cacheRoot, "npm", entryName(version, integrity));
}
function privateEntry(canonical, token) {
	return `${canonical}.${token}`;
}
/** Whether a directory name under `npm/` is an entry rather than a lease dir, a gate or a deletion in progress. */
function isEntryName(name) {
	return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?-[0-9a-f]{16}(?:\.[0-9a-f]{16})?$/.test(name);
}
function readManifest(dir) {
	try {
		const pkg = JSON.parse((0, node_fs.readFileSync)((0, node_path.join)(dir, "package.json"), "utf8"));
		const engines = pkg["engines"];
		const node = typeof engines === "object" && engines !== null ? engines["node"] : void 0;
		return {
			name: pkg["name"],
			version: pkg["version"],
			enginesNode: typeof node === "string" ? node : null
		};
	} catch {
		return null;
	}
}
/**
* Whether an entry may run (spec SEC-5): verified for this integrity, owned by the current user,
* and holding the npm it claims. Never deletes anything.
*/
function validateEntry(entryPath, integrity) {
	try {
		const stat = (0, node_fs.statSync)(entryPath);
		if (!stat.isDirectory() || process.getuid !== void 0 && stat.uid !== process.getuid()) return false;
	} catch {
		return false;
	}
	const verified = readVerified(entryPath);
	if (verified === null || verified.integrity !== integrity) return false;
	const manifest = readManifest(entryPath);
	return manifest !== null && manifest.name === "npm" && manifest.version === verified.version;
}
/** Every verified entry in the cache as a candidate, whatever its validity; use-time validation decides. */
function listEntries(cacheRoot, keys = []) {
	let names;
	try {
		names = (0, node_fs.readdirSync)((0, node_path.join)(cacheRoot, "npm"));
	} catch {
		return [];
	}
	const candidates = [];
	for (const name of names) {
		if (!isEntryName(name)) continue;
		const entryPath = (0, node_path.join)(cacheRoot, "npm", name);
		const verified = readVerified(entryPath);
		const manifest = readManifest(entryPath);
		if (verified === null || manifest === null || manifest.version !== verified.version) continue;
		if (verified.keyid !== null && keys.some((key) => key.keyid === verified.keyid && key.revoked === true)) continue;
		candidates.push({
			version: verified.version,
			enginesNode: manifest.enginesNode,
			integrity: verified.integrity,
			entryPath,
			signatures: null,
			keyid: verified.keyid,
			digests: {
				sha256: verified.sha256,
				sha224: verified.sha224
			}
		});
	}
	return candidates;
}
function isCollision(error) {
	const code = error.code;
	return code === "EEXIST" || code === "ENOTEMPTY" || code === "EPERM" || code === "EISDIR";
}
/**
* Moves a verified temp dir into the cache under a lease (spec SEC-4). The lease exists before the
* rename, so a prune never sees the entry without it; a lost race reuses or sidesteps the winner's entry.
*/
function publishEntry(tempDir, canonical, integrity, owner) {
	const lease = require_lease.createLease(canonical, owner);
	if ((0, node_fs.existsSync)(require_lease.gatePath(canonical)) && require_lease.ownerLive(require_lease.gatePath(canonical))) {
		lease.release();
		return publishPrivately(tempDir, canonical, owner);
	}
	if (!require_lease.leaseSurvived(lease)) return publishEntry(tempDir, canonical, integrity, owner);
	try {
		(0, node_fs.renameSync)(tempDir, canonical);
		return {
			entryPath: canonical,
			lease
		};
	} catch (error) {
		if (!isCollision(error)) {
			lease.release();
			throw error;
		}
	}
	if (validateEntry(canonical, integrity)) {
		(0, node_fs.rmSync)(tempDir, {
			recursive: true,
			force: true
		});
		return {
			entryPath: canonical,
			lease
		};
	}
	lease.release();
	return publishPrivately(tempDir, canonical, owner);
}
function publishPrivately(tempDir, canonical, owner) {
	for (;;) {
		const entryPath = privateEntry(canonical, require_lease.newToken());
		const privateLease = require_lease.createLease(entryPath, owner);
		if ((0, node_fs.existsSync)(require_lease.gatePath(entryPath)) && require_lease.ownerLive(require_lease.gatePath(entryPath))) {
			privateLease.release();
			continue;
		}
		if (!require_lease.leaseSurvived(privateLease)) continue;
		try {
			(0, node_fs.renameSync)(tempDir, entryPath);
		} catch (error) {
			privateLease.release();
			throw error;
		}
		return {
			entryPath,
			lease: privateLease
		};
	}
}
// src/state/prune.ts
const USED_SUFFIX = ".used";
/** Records a resolution of `entry` for the prune age, in a sidecar so the entry itself stays untouched. */
function touchUsed(entry) {
	const marker = `${entry}${USED_SUFFIX}`;
	try {
		const now = /* @__PURE__ */ new Date();
		(0, node_fs.utimesSync)(marker, now, now);
	} catch {
		(0, node_fs.writeFileSync)(marker, "", { flag: "a" });
	}
}
function lastUsed(entry) {
	try {
		return (0, node_fs.statSync)(`${entry}${USED_SUFFIX}`).mtimeMs;
	} catch {
		return null;
	}
}
/** Why one entry would go, or null to keep it. */
function pruneReason(cacheRoot, name, options) {
	const entry = (0, node_path.join)(cacheRoot, "npm", name);
	if (name.includes(".deleting.")) return "leftover";
	if (!isEntryName(name)) return null;
	const verified = readVerified(entry);
	if (verified === null || !validateEntry(entry, verified.integrity)) return "invalid";
	if (/\.[0-9a-f]{16}$/.test(name) && !require_lease.listLeases(entry).some((lease) => require_lease.ownerLive(lease))) return "orphan-private";
	const used = lastUsed(entry);
	return (options.now ?? Date.now()) - (used ?? (0, node_fs.statSync)(entry).mtimeMs) > options.maxAgeMs ? "stale" : null;
}
/**
* Removes one entry the exclusive way (spec LEASE-1): gate, drop dead leases, bail on a live one, rename aside, drop the gate, delete.
* After the gate is gone nothing here touches the entry's paths again.
*/
function pruneEntry(entry, owner) {
	if ((0, node_fs.existsSync)(require_lease.gatePath(entry)) && !require_lease.ownerLive(require_lease.gatePath(entry))) require_lease.removeGate(entry);
	if (!require_lease.createGate(entry, owner)) return false;
	for (const lease of require_lease.listLeases(entry)) if (!require_lease.ownerLive(lease)) (0, node_fs.rmSync)(lease, { force: true });
	if (require_lease.listLeases(entry).length > 0) {
		require_lease.removeGate(entry);
		return false;
	}
	const token = require_lease.newToken();
	const deletingEntry = `${entry}.deleting.${token}`;
	const deletingLeases = `${entry}.leases.deleting.${token}`;
	if ((0, node_fs.existsSync)(entry)) require_atomic.atomicRename(entry, deletingEntry);
	if ((0, node_fs.existsSync)(require_lease.leasesDir(entry))) require_atomic.atomicRename(require_lease.leasesDir(entry), deletingLeases);
	require_lease.removeGate(entry);
	require_atomic.removeWithRetry(deletingEntry);
	require_atomic.removeWithRetry(deletingLeases);
	(0, node_fs.rmSync)(`${entry}${USED_SUFFIX}`, { force: true });
	return true;
}
const STAGING_MAX_AGE_MS = 864e5;
/** Work dirs a crashed extraction left under `staging/`; a live one is never a day old. */
function pruneStaging(cacheRoot, now) {
	let names;
	try {
		names = (0, node_fs.readdirSync)(stagingDir(cacheRoot));
	} catch {
		return;
	}
	for (const name of names) {
		const dir = (0, node_path.join)(stagingDir(cacheRoot), name);
		try {
			if (now - (0, node_fs.statSync)(dir).mtimeMs > STAGING_MAX_AGE_MS) require_atomic.removeWithRetry(dir);
		} catch {}
	}
}
/** Prunes the whole cache; the caller holds the exclusive lock (MUT-1) so only one prune ever runs. */
function pruneCache(cacheRoot, owner, options) {
	const report = {
		removed: [],
		kept: [],
		skipped: []
	};
	pruneStaging(cacheRoot, options.now ?? Date.now());
	let names;
	try {
		names = (0, node_fs.readdirSync)((0, node_path.join)(cacheRoot, "npm"));
	} catch {
		return report;
	}
	for (const name of names) {
		const entry = (0, node_path.join)(cacheRoot, "npm", name);
		if (name.endsWith(".leases") && (0, node_fs.existsSync)(entry) && !(0, node_fs.existsSync)(entry.slice(0, -7))) {
			(pruneEntry(entry.slice(0, -7), owner) ? report.removed : report.skipped).push(name);
			continue;
		}
		if (name.endsWith(".prune") && !(0, node_fs.existsSync)(entry.slice(0, -6)) && !require_lease.ownerLive(entry)) {
			(0, node_fs.rmSync)(entry, { force: true });
			report.removed.push(name);
			continue;
		}
		const reason = pruneReason(cacheRoot, name, options);
		if (reason === null) {
			if (isEntryName(name)) report.kept.push(name);
			continue;
		}
		if (reason === "leftover") {
			require_atomic.removeWithRetry(entry);
			report.removed.push(name);
			continue;
		}
		if (pruneEntry(entry, owner)) report.removed.push(name);
		else report.skipped.push(name);
	}
	return report;
}
// ../../node_modules/.pnpm/walk-up-path@4.0.0/node_modules/walk-up-path/dist/commonjs/index.js
var require_commonjs = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports) => {
	Object.defineProperty(exports, "__esModule", { value: true });
	exports.walkUp = void 0;
	const path_1 = require("path");
	const walkUp = function* (path) {
		for (path = (0, path_1.resolve)(path); path;) {
			yield path;
			const pp = (0, path_1.dirname)(path);
			if (pp === path) break;
			else path = pp;
		}
	};
	exports.walkUp = walkUp;
}));
// ../../node_modules/.pnpm/ini@6.0.0/node_modules/ini/lib/ini.js
var require_ini = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { hasOwnProperty } = Object.prototype;
	const encode = (obj, opt = {}) => {
		if (typeof opt === "string") opt = { section: opt };
		opt.align = opt.align === true;
		opt.newline = opt.newline === true;
		opt.sort = opt.sort === true;
		opt.whitespace = opt.whitespace === true || opt.align === true;
		/* istanbul ignore next */
		opt.platform = opt.platform || typeof process !== "undefined" && process.platform;
		opt.bracketedArray = opt.bracketedArray !== false;
		/* istanbul ignore next */
		const eol = opt.platform === "win32" ? "\r\n" : "\n";
		const separator = opt.whitespace ? " = " : "=";
		const children = [];
		const keys = opt.sort ? Object.keys(obj).sort() : Object.keys(obj);
		let padToChars = 0;
		if (opt.align) padToChars = safe(keys.filter((k) => obj[k] === null || Array.isArray(obj[k]) || typeof obj[k] !== "object").map((k) => Array.isArray(obj[k]) ? `${k}[]` : k).concat([""]).reduce((a, b) => safe(a).length >= safe(b).length ? a : b)).length;
		let out = "";
		const arraySuffix = opt.bracketedArray ? "[]" : "";
		for (const k of keys) {
			const val = obj[k];
			if (val && Array.isArray(val)) for (const item of val) out += safe(`${k}${arraySuffix}`).padEnd(padToChars, " ") + separator + safe(item) + eol;
			else if (val && typeof val === "object") children.push(k);
			else out += safe(k).padEnd(padToChars, " ") + separator + safe(val) + eol;
		}
		if (opt.section && out.length) out = "[" + safe(opt.section) + "]" + (opt.newline ? eol + eol : eol) + out;
		for (const k of children) {
			const nk = splitSections(k, ".").join("\\.");
			const section = (opt.section ? opt.section + "." : "") + nk;
			const child = encode(obj[k], {
				...opt,
				section
			});
			if (out.length && child.length) out += eol;
			out += child;
		}
		return out;
	};
	function splitSections(str, separator) {
		var lastMatchIndex = 0;
		var lastSeparatorIndex = 0;
		var nextIndex = 0;
		var sections = [];
		do {
			nextIndex = str.indexOf(separator, lastMatchIndex);
			if (nextIndex !== -1) {
				lastMatchIndex = nextIndex + separator.length;
				if (nextIndex > 0 && str[nextIndex - 1] === "\\") continue;
				sections.push(str.slice(lastSeparatorIndex, nextIndex));
				lastSeparatorIndex = nextIndex + separator.length;
			}
		} while (nextIndex !== -1);
		sections.push(str.slice(lastSeparatorIndex));
		return sections;
	}
	const decode = (str, opt = {}) => {
		opt.bracketedArray = opt.bracketedArray !== false;
		const out = Object.create(null);
		let p = out;
		let section = null;
		const re = /^\[([^\]]*)\]\s*$|^([^=]+)(=(.*))?$/i;
		const lines = str.split(/[\r\n]+/g);
		const duplicates = {};
		for (const line of lines) {
			if (!line || line.match(/^\s*[;#]/) || line.match(/^\s*$/)) continue;
			const match = line.match(re);
			if (!match) continue;
			if (match[1] !== void 0) {
				section = unsafe(match[1]);
				if (section === "__proto__") {
					p = Object.create(null);
					continue;
				}
				p = out[section] = out[section] || Object.create(null);
				continue;
			}
			const keyRaw = unsafe(match[2]);
			let isArray;
			if (opt.bracketedArray) isArray = keyRaw.length > 2 && keyRaw.slice(-2) === "[]";
			else {
				duplicates[keyRaw] = (duplicates?.[keyRaw] || 0) + 1;
				isArray = duplicates[keyRaw] > 1;
			}
			const key = isArray && keyRaw.endsWith("[]") ? keyRaw.slice(0, -2) : keyRaw;
			if (key === "__proto__") continue;
			const valueRaw = match[3] ? unsafe(match[4]) : true;
			const value = valueRaw === "true" || valueRaw === "false" || valueRaw === "null" ? JSON.parse(valueRaw) : valueRaw;
			if (isArray) {
				if (!hasOwnProperty.call(p, key)) p[key] = [];
				else if (!Array.isArray(p[key])) p[key] = [p[key]];
			}
			if (Array.isArray(p[key])) p[key].push(value);
			else p[key] = value;
		}
		const remove = [];
		for (const k of Object.keys(out)) {
			if (!hasOwnProperty.call(out, k) || typeof out[k] !== "object" || Array.isArray(out[k])) continue;
			const parts = splitSections(k, ".");
			p = out;
			const l = parts.pop();
			const nl = l.replace(/\\\./g, ".");
			for (const part of parts) {
				if (part === "__proto__") continue;
				if (!hasOwnProperty.call(p, part) || typeof p[part] !== "object") p[part] = Object.create(null);
				p = p[part];
			}
			if (p === out && nl === l) continue;
			p[nl] = out[k];
			remove.push(k);
		}
		for (const del of remove) delete out[del];
		return out;
	};
	const isQuoted = (val) => {
		return val.startsWith("\"") && val.endsWith("\"") || val.startsWith("'") && val.endsWith("'");
	};
	const safe = (val) => {
		if (typeof val !== "string" || val.match(/[=\r\n]/) || val.match(/^\[/) || val.length > 1 && isQuoted(val) || val !== val.trim()) return JSON.stringify(val);
		return val.split(";").join("\\;").split("#").join("\\#");
	};
	const unsafe = (val) => {
		val = (val || "").trim();
		if (isQuoted(val)) {
			if (val.charAt(0) === "'") val = val.slice(1, -1);
			try {
				val = JSON.parse(val);
			} catch {}
		} else {
			let esc = false;
			let unesc = "";
			for (let i = 0, l = val.length; i < l; i++) {
				const c = val.charAt(i);
				if (esc) {
					if ("\\;#".indexOf(c) !== -1) unesc += c;
					else unesc += "\\" + c;
					esc = false;
				} else if (";#".indexOf(c) !== -1) break;
				else if (c === "\\") esc = true;
				else unesc += c;
			}
			if (esc) unesc += "\\";
			return unesc.trim();
		}
		return val;
	};
	module.exports = {
		parse: decode,
		decode,
		stringify: encode,
		encode,
		safe,
		unsafe
	};
}));
// ../../node_modules/.pnpm/abbrev@4.0.0/node_modules/abbrev/lib/index.js
var require_lib$13 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	module.exports = abbrev;
	function abbrev(...args) {
		let list = args;
		if (args.length === 1 && (Array.isArray(args[0]) || typeof args[0] === "string")) list = [].concat(args[0]);
		for (let i = 0, l = list.length; i < l; i++) list[i] = typeof list[i] === "string" ? list[i] : String(list[i]);
		list = list.sort(lexSort);
		const abbrevs = {};
		let prev = "";
		for (let ii = 0, ll = list.length; ii < ll; ii++) {
			const current = list[ii];
			const next = list[ii + 1] || "";
			let nextMatches = true;
			let prevMatches = true;
			if (current === next) continue;
			let j = 0;
			const cl = current.length;
			for (; j < cl; j++) {
				const curChar = current.charAt(j);
				nextMatches = nextMatches && curChar === next.charAt(j);
				prevMatches = prevMatches && curChar === prev.charAt(j);
				if (!nextMatches && !prevMatches) {
					j++;
					break;
				}
			}
			prev = current;
			if (j === cl) {
				abbrevs[current] = current;
				continue;
			}
			for (let a = current.slice(0, j); j <= cl; j++) {
				abbrevs[a] = current;
				a += current.charAt(j);
			}
		}
		return abbrevs;
	}
	function lexSort(a, b) {
		return a === b ? 0 : a > b ? 1 : -1;
	}
}));
// ../../node_modules/.pnpm/nopt@9.0.0/node_modules/nopt/lib/debug.js
var require_debug = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	/* istanbul ignore next */
	module.exports = process.env.DEBUG_NOPT || process.env.NOPT_DEBUG ? (...a) => console.error(...a) : () => {};
}));
// ../../node_modules/.pnpm/nopt@9.0.0/node_modules/nopt/lib/type-defs.js
var require_type_defs$1 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const url = require("url");
	const path = require("path");
	const Stream = require("stream").Stream;
	const os = require("os");
	const debug = require_debug();
	function validateString(data, k, val) {
		data[k] = String(val);
	}
	function validatePath(data, k, val) {
		if (val === true) return false;
		if (val === null) return true;
		val = String(val);
		const homePattern = process.platform === "win32" ? /^~(\/|\\)/ : /^~\//;
		const home = os.homedir();
		if (home && val.match(homePattern)) data[k] = path.resolve(home, val.slice(2));
		else data[k] = path.resolve(val);
		return true;
	}
	function validateNumber(data, k, val) {
		debug("validate Number %j %j %j", k, val, isNaN(val));
		if (isNaN(val)) return false;
		data[k] = +val;
	}
	function validateDate(data, k, val) {
		const s = Date.parse(val);
		debug("validate Date %j %j %j", k, val, s);
		if (isNaN(s)) return false;
		data[k] = new Date(val);
	}
	function validateBoolean(data, k, val) {
		if (typeof val === "string") {
			if (!isNaN(val)) val = !!+val;
			else if (val === "null" || val === "false") val = false;
			else val = true;
		} else val = !!val;
		data[k] = val;
	}
	function validateUrl(data, k, val) {
		val = url.parse(String(val));
		if (!val.host) return false;
		data[k] = val.href;
	}
	function validateStream(data, k, val) {
		if (!(val instanceof Stream)) return false;
		data[k] = val;
	}
	module.exports = {
		String: {
			type: String,
			validate: validateString
		},
		Boolean: {
			type: Boolean,
			validate: validateBoolean
		},
		url: {
			type: url,
			validate: validateUrl
		},
		Number: {
			type: Number,
			validate: validateNumber
		},
		path: {
			type: path,
			validate: validatePath
		},
		Stream: {
			type: Stream,
			validate: validateStream
		},
		Date: {
			type: Date,
			validate: validateDate
		},
		Array: { type: Array }
	};
}));
// ../../node_modules/.pnpm/nopt@9.0.0/node_modules/nopt/lib/nopt-lib.js
var require_nopt_lib = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const abbrev = require_lib$13();
	const debug = require_debug();
	const defaultTypeDefs = require_type_defs$1();
	const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
	const getType = (k, { types, dynamicTypes }) => {
		let hasType = hasOwn(types, k);
		let type = types[k];
		if (!hasType && typeof dynamicTypes === "function") {
			const matchedType = dynamicTypes(k);
			if (matchedType !== void 0) {
				type = matchedType;
				hasType = true;
			}
		}
		return [hasType, type];
	};
	const isTypeDef = (type, def) => def && type === def;
	const hasTypeDef = (type, def) => def && type.indexOf(def) !== -1;
	const doesNotHaveTypeDef = (type, def) => def && !hasTypeDef(type, def);
	function nopt(args, { types, shorthands, typeDefs, invalidHandler, unknownHandler, abbrevHandler, typeDefault, dynamicTypes } = {}) {
		debug(types, shorthands, args, typeDefs);
		const data = {};
		const argv = {
			remain: [],
			cooked: args,
			original: args.slice(0)
		};
		parse(args, data, argv.remain, {
			typeDefs,
			types,
			dynamicTypes,
			shorthands,
			unknownHandler,
			abbrevHandler
		});
		clean(data, {
			types,
			dynamicTypes,
			typeDefs,
			invalidHandler,
			typeDefault
		});
		data.argv = argv;
		Object.defineProperty(data.argv, "toString", {
			value: function() {
				return this.original.map(JSON.stringify).join(" ");
			},
			enumerable: false
		});
		return data;
	}
	function clean(data, { types = {}, typeDefs = {}, dynamicTypes, invalidHandler, typeDefault } = {}) {
		const StringType = typeDefs.String?.type;
		const NumberType = typeDefs.Number?.type;
		const ArrayType = typeDefs.Array?.type;
		const BooleanType = typeDefs.Boolean?.type;
		const DateType = typeDefs.Date?.type;
		const hasTypeDefault = typeof typeDefault !== "undefined";
		if (!hasTypeDefault) {
			typeDefault = [
				false,
				true,
				null
			];
			if (StringType) typeDefault.push(StringType);
			if (ArrayType) typeDefault.push(ArrayType);
		}
		const remove = {};
		Object.keys(data).forEach((k) => {
			if (k === "argv") return;
			let val = data[k];
			debug("val=%j", val);
			const isArray = Array.isArray(val);
			let [hasType, rawType] = getType(k, {
				types,
				dynamicTypes
			});
			let type = rawType;
			if (!isArray) val = [val];
			if (!type) type = typeDefault;
			if (isTypeDef(type, ArrayType)) type = typeDefault.concat(ArrayType);
			if (!Array.isArray(type)) type = [type];
			debug("val=%j", val);
			debug("types=", type);
			val = val.map((v) => {
				if (typeof v === "string") {
					debug("string %j", v);
					v = v.trim();
					if (v === "null" && ~type.indexOf(null) || v === "true" && (~type.indexOf(true) || hasTypeDef(type, BooleanType)) || v === "false" && (~type.indexOf(false) || hasTypeDef(type, BooleanType))) {
						v = JSON.parse(v);
						debug("jsonable %j", v);
					} else if (hasTypeDef(type, NumberType) && !isNaN(v)) {
						debug("convert to number", v);
						v = +v;
					} else if (hasTypeDef(type, DateType) && !isNaN(Date.parse(v))) {
						debug("convert to date", v);
						v = new Date(v);
					}
				}
				if (!hasType) {
					if (!hasTypeDefault) return v;
					rawType = typeDefault;
				}
				if (v === false && ~type.indexOf(null) && !(~type.indexOf(false) || hasTypeDef(type, BooleanType))) v = null;
				const d = {};
				d[k] = v;
				debug("prevalidated val", d, v, rawType);
				if (!validate(d, k, v, rawType, { typeDefs })) {
					if (invalidHandler) invalidHandler(k, v, rawType, data);
					else if (invalidHandler !== false) debug("invalid: " + k + "=" + v, rawType);
					return remove;
				}
				debug("validated v", d, v, rawType);
				return d[k];
			}).filter((v) => v !== remove);
			if (!val.length && doesNotHaveTypeDef(type, ArrayType)) {
				debug("VAL HAS NO LENGTH, DELETE IT", val, k, type.indexOf(ArrayType));
				delete data[k];
			} else if (isArray) {
				debug(isArray, data[k], val);
				data[k] = val;
			} else data[k] = val[0];
			debug("k=%s val=%j", k, val, data[k]);
		});
	}
	function validate(data, k, val, type, { typeDefs } = {}) {
		const ArrayType = typeDefs?.Array?.type;
		if (Array.isArray(type)) {
			for (let i = 0, l = type.length; i < l; i++) {
				if (isTypeDef(type[i], ArrayType)) continue;
				if (validate(data, k, val, type[i], { typeDefs })) return true;
			}
			delete data[k];
			return false;
		}
		if (isTypeDef(type, ArrayType)) return true;
		if (type !== type) {
			debug("Poison NaN", k, val, type);
			delete data[k];
			return false;
		}
		if (val === type) {
			debug("Explicitly allowed %j", val);
			data[k] = val;
			return true;
		}
		let ok = false;
		const types = Object.keys(typeDefs);
		for (let i = 0, l = types.length; i < l; i++) {
			debug("test type %j %j %j", k, val, types[i]);
			const t = typeDefs[types[i]];
			if (t && (type && type.name && t.type && t.type.name ? type.name === t.type.name : type === t.type)) {
				const d = {};
				ok = t.validate(d, k, val) !== false;
				val = d[k];
				if (ok) {
					data[k] = val;
					break;
				}
			}
		}
		debug("OK? %j (%j %j %j)", ok, k, val, types[types.length - 1]);
		if (!ok) delete data[k];
		return ok;
	}
	function parse(args, data, remain, { types = {}, typeDefs = {}, shorthands = {}, dynamicTypes, unknownHandler, abbrevHandler } = {}) {
		const StringType = typeDefs.String?.type;
		const NumberType = typeDefs.Number?.type;
		const ArrayType = typeDefs.Array?.type;
		const BooleanType = typeDefs.Boolean?.type;
		debug("parse", args, data, remain);
		const abbrevs = abbrev(Object.keys(types));
		debug("abbrevs=%j", abbrevs);
		const shortAbbr = abbrev(Object.keys(shorthands));
		for (let i = 0; i < args.length; i++) {
			let arg = args[i];
			debug("arg", arg);
			if (arg.match(/^-{2,}$/)) {
				remain.push.apply(remain, args.slice(i + 1));
				args[i] = "--";
				break;
			}
			let hadEq = false;
			if (arg.charAt(0) === "-" && arg.length > 1) {
				const at = arg.indexOf("=");
				if (at > -1) {
					hadEq = true;
					const v = arg.slice(at + 1);
					arg = arg.slice(0, at);
					args.splice(i, 1, arg, v);
				}
				const shRes = resolveShort(arg, shortAbbr, abbrevs, {
					shorthands,
					abbrevHandler
				});
				debug("arg=%j shRes=%j", arg, shRes);
				if (shRes) {
					args.splice.apply(args, [i, 1].concat(shRes));
					if (arg !== shRes[0]) {
						i--;
						continue;
					}
				}
				arg = arg.replace(/^-+/, "");
				let no = null;
				while (arg.toLowerCase().indexOf("no-") === 0) {
					no = !no;
					arg = arg.slice(3);
				}
				if (abbrevs[arg] && abbrevs[arg] !== arg) {
					if (abbrevHandler) abbrevHandler(arg, abbrevs[arg]);
					else if (abbrevHandler !== false) debug(`abbrev: ${arg} -> ${abbrevs[arg]}`);
					arg = abbrevs[arg];
				}
				let [hasType, argType] = getType(arg, {
					types,
					dynamicTypes
				});
				let isTypeArray = Array.isArray(argType);
				if (isTypeArray && argType.length === 1) {
					isTypeArray = false;
					argType = argType[0];
				}
				let isArray = isTypeDef(argType, ArrayType) || isTypeArray && hasTypeDef(argType, ArrayType);
				if (!hasType && hasOwn(data, arg)) {
					if (!Array.isArray(data[arg])) data[arg] = [data[arg]];
					isArray = true;
				}
				let val;
				let la = args[i + 1];
				const isBool = typeof no === "boolean" || isTypeDef(argType, BooleanType) || isTypeArray && hasTypeDef(argType, BooleanType) || typeof argType === "undefined" && !hadEq || la === "false" && (argType === null || isTypeArray && ~argType.indexOf(null));
				if (typeof argType === "undefined") {
					const hangingLa = !hadEq && la && !la?.startsWith("-") && !["true", "false"].includes(la);
					if (unknownHandler) {
						if (hangingLa) unknownHandler(arg, la);
						else unknownHandler(arg);
					} else if (unknownHandler !== false) {
						debug(`unknown: ${arg}`);
						if (hangingLa) debug(`unknown: ${la} parsed as normal opt`);
					}
				}
				if (isBool) {
					val = !no;
					if (la === "true" || la === "false") {
						val = JSON.parse(la);
						la = null;
						if (no) val = !val;
						i++;
					}
					if (isTypeArray && la) {
						if (~argType.indexOf(la)) {
							val = la;
							i++;
						} else if (la === "null" && ~argType.indexOf(null)) {
							val = null;
							i++;
						} else if (!la.match(/^-{2,}[^-]/) && !isNaN(la) && hasTypeDef(argType, NumberType)) {
							val = +la;
							i++;
						} else if (!la.match(/^-[^-]/) && hasTypeDef(argType, StringType)) {
							val = la;
							i++;
						}
					}
					if (isArray) (data[arg] = data[arg] || []).push(val);
					else data[arg] = val;
					continue;
				}
				if (isTypeDef(argType, StringType)) {
					if (la === void 0) la = "";
					else if (la.match(/^-{1,2}[^-]+/)) {
						la = "";
						i--;
					}
				}
				if (la && la.match(/^-{2,}$/)) {
					la = void 0;
					i--;
				}
				val = la === void 0 ? true : la;
				if (isArray) (data[arg] = data[arg] || []).push(val);
				else data[arg] = val;
				i++;
				continue;
			}
			remain.push(arg);
		}
	}
	const SINGLES = Symbol("singles");
	const singleCharacters = (arg, shorthands) => {
		let singles = shorthands[SINGLES];
		if (!singles) {
			singles = Object.keys(shorthands).filter((s) => s.length === 1).reduce((l, r) => {
				l[r] = true;
				return l;
			}, {});
			shorthands[SINGLES] = singles;
			debug("shorthand singles", singles);
		}
		const chrs = arg.split("").filter((c) => singles[c]);
		return chrs.join("") === arg ? chrs : null;
	};
	function resolveShort(arg, ...rest) {
		const { abbrevHandler, types = {}, shorthands = {} } = rest.length ? rest.pop() : {};
		const shortAbbr = rest[0] ?? abbrev(Object.keys(shorthands));
		const abbrevs = rest[1] ?? abbrev(Object.keys(types));
		arg = arg.replace(/^-+/, "");
		if (abbrevs[arg] === arg) return null;
		if (shorthands[arg]) {
			if (shorthands[arg] && !Array.isArray(shorthands[arg])) shorthands[arg] = shorthands[arg].split(/\s+/);
			return shorthands[arg];
		}
		const chrs = singleCharacters(arg, shorthands);
		if (chrs) return chrs.map((c) => shorthands[c]).reduce((l, r) => l.concat(r), []);
		if (abbrevs[arg] && !shorthands[arg]) return null;
		if (shortAbbr[arg]) {
			if (abbrevHandler) abbrevHandler(arg, shortAbbr[arg]);
			else if (abbrevHandler !== false) debug(`abbrev: ${arg} -> ${shortAbbr[arg]}`);
			arg = shortAbbr[arg];
		}
		if (shorthands[arg] && !Array.isArray(shorthands[arg])) shorthands[arg] = shorthands[arg].split(/\s+/);
		return shorthands[arg];
	}
	module.exports = {
		nopt,
		clean,
		parse,
		validate,
		resolveShort,
		typeDefs: defaultTypeDefs
	};
}));
// ../../node_modules/.pnpm/nopt@9.0.0/node_modules/nopt/lib/nopt.js
var require_nopt = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const lib = require_nopt_lib();
	const defaultTypeDefs = require_type_defs$1();
	module.exports = exports = nopt;
	exports.clean = clean;
	exports.typeDefs = defaultTypeDefs;
	exports.lib = lib;
	function nopt(types, shorthands, args = process.argv, slice = 2) {
		return lib.nopt(args.slice(slice), {
			types: types || {},
			shorthands: shorthands || {},
			typeDefs: exports.typeDefs,
			invalidHandler: exports.invalidHandler,
			unknownHandler: exports.unknownHandler,
			abbrevHandler: exports.abbrevHandler
		});
	}
	function clean(data, types, typeDefs = exports.typeDefs) {
		return lib.clean(data, {
			types: types || {},
			typeDefs,
			invalidHandler: exports.invalidHandler,
			unknownHandler: exports.unknownHandler,
			abbrevHandler: exports.abbrevHandler
		});
	}
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/umask.js
var require_umask = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const parse = (val) => {
		// istanbul ignore else
		if (typeof val === "string") {
			if (/^0o?[0-7]+$/.test(val)) return parseInt(val.replace(/^0o?/, ""), 8);
			else if (/^[1-9][0-9]*$/.test(val)) return parseInt(val, 10);
			else throw new Error(`invalid umask value: ${val}`);
		} else {
			if (typeof val !== "number") throw new Error(`invalid umask value: ${val}`);
			val = Math.floor(val);
			if (val < 0 || val > 511) throw new Error(`invalid umask value: ${val}`);
			return val;
		}
	};
	const validate = (data, k, val) => {
		try {
			data[k] = parse(val);
			return true;
		} catch (er) {
			return false;
		}
	};
	module.exports = {
		parse,
		validate
	};
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/type-defs.js
var require_type_defs = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const nopt = require_nopt();
	const { validate: validateUmask } = require_umask();
	var Umask = class {};
	var Semver = class {};
	const semverValid = require_commonjs$2.require_valid$1();
	const validateSemver = (data, k, val) => {
		const valid = semverValid(val);
		if (!valid) return false;
		data[k] = valid;
	};
	const noptValidatePath = nopt.typeDefs.path.validate;
	const validatePath = (data, k, val) => {
		if (typeof val !== "string") return false;
		return noptValidatePath(data, k, val);
	};
	module.exports = {
		...nopt.typeDefs,
		semver: {
			type: Semver,
			validate: validateSemver,
			description: "full valid SemVer string"
		},
		Umask: {
			type: Umask,
			validate: validateUmask,
			description: "octal number in range 0o000..0o777 (0..511)"
		},
		url: {
			...nopt.typeDefs.url,
			description: "full url with \"http://\""
		},
		path: {
			...nopt.typeDefs.path,
			validate: validatePath,
			description: "valid filesystem path"
		},
		Number: {
			...nopt.typeDefs.Number,
			description: "numeric value"
		},
		Boolean: {
			...nopt.typeDefs.Boolean,
			description: "boolean value (true or false)"
		},
		Date: {
			...nopt.typeDefs.Date,
			description: "valid Date string"
		}
	};
	nopt.typeDefs = module.exports;
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/nerf-dart.js
var require_nerf_dart = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { URL } = require("node:url");
	/**
	* Maps a URL to an identifier.
	*
	* Name courtesy schiffertronix media LLC, a New Jersey corporation
	*
	* @param {String} uri The URL to be nerfed.
	*
	* @returns {String} A nerfed URL.
	*/
	module.exports = (url) => {
		const parsed = new URL(url);
		const from = `${parsed.protocol}//${parsed.host}${parsed.pathname}`;
		const rel = new URL(".", from);
		return `//${rel.host}${rel.pathname}`;
	};
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/env-replace.js
var require_env_replace = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const envExpr = /(?<!\\)(\\*)\$\{([^${}?]+)(\?)?\}/g;
	module.exports = (f, env) => f.replace(envExpr, (orig, esc, name, modifier) => {
		const fallback = modifier === "?" ? "" : `$\{${name}}`;
		const val = env[name] !== void 0 ? env[name] : fallback;
		if (esc.length % 2) return orig.slice((esc.length + 1) / 2);
		return esc.slice(esc.length / 2) + val;
	});
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/parse-field.js
var require_parse_field = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const typeDefs = require_type_defs();
	const envReplace = require_env_replace();
	const { resolve } = require("node:path");
	const { parse: umaskParse } = require_umask();
	const parseField = (f, key, opts, listElement = false) => {
		if (typeof f !== "string" && !Array.isArray(f)) return f;
		const { platform, types, home, env } = opts;
		const typeList = new Set([].concat(types[key]));
		const isPath = typeList.has(typeDefs.path.type);
		const isBool = typeList.has(typeDefs.Boolean.type);
		const isString = isPath || typeList.has(typeDefs.String.type);
		const isUmask = typeList.has(typeDefs.Umask.type);
		const isNumber = typeList.has(typeDefs.Number.type);
		const isList = !listElement && typeList.has(Array);
		const isDate = typeList.has(typeDefs.Date.type);
		if (Array.isArray(f)) return !isList ? f : f.map((field) => parseField(field, key, opts, true));
		f = f.trim();
		if (isList) return parseField(f.split("\n\n"), key, opts);
		if (isBool && !isString && f === "") return true;
		if (!isString && !isPath && !isNumber) switch (f) {
			case "true": return true;
			case "false": return false;
			case "null": return null;
			case "undefined": return;
		}
		f = envReplace(f, env);
		if (isDate) return new Date(f);
		if (isPath) {
			if ((platform === "win32" ? /^~(\/|\\)/ : /^~\//).test(f) && home) f = resolve(home, f.slice(2));
			else f = resolve(f);
		}
		if (isUmask) try {
			return umaskParse(f);
		} catch (er) {
			return f;
		}
		if (isNumber && !isNaN(f)) f = +f;
		return f;
	};
	module.exports = parseField;
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/set-envs.js
var require_set_envs = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const envKey = (key, val) => {
		return !/^[/@_]/.test(key) && typeof envVal(val) === "string" && `npm_config_${key.replace(/-/g, "_").toLowerCase()}`;
	};
	const envVal = (val) => Array.isArray(val) ? val.map((v) => envVal(v)).join("\n\n") : val === null || val === void 0 || val === false ? "" : typeof val === "object" ? null : String(val);
	const sameConfigValue = (def, val) => !Array.isArray(val) || !Array.isArray(def) ? def === val : sameArrayValue(def, val);
	const sameArrayValue = (def, val) => {
		if (def.length !== val.length) return false;
		for (let i = 0; i < def.length; i++)
 /* istanbul ignore next - there are no array configs where the default
		* is not an empty array, so this loop is a no-op, but it's the correct
		* thing to do if we ever DO add a config like that. */
		if (def[i] !== val[i]) return false;
		return true;
	};
	const setEnv = (env, rawKey, rawVal) => {
		const val = envVal(rawVal);
		const key = envKey(rawKey, val);
		if (key && val !== null) env[key] = val;
	};
	const setEnvs = (config) => {
		const { env, defaults, definitions, list: [cliConf, envConf] } = config;
		env.INIT_CWD = process.cwd();
		const cliSet = new Set(Object.keys(cliConf));
		const envSet = new Set(Object.keys(envConf));
		for (const key in cliConf) {
			const { deprecated, envExport = true } = definitions[key] || {};
			if (deprecated || envExport === false) continue;
			if (sameConfigValue(defaults[key], cliConf[key])) {
				if (!sameConfigValue(envConf[key], cliConf[key])) setEnv(env, key, cliConf[key]);
			} else if (!(envSet.has(key) && !cliSet.has(key))) setEnv(env, key, cliConf[key]);
		}
		env.HOME = config.home;
		env.npm_config_global_prefix = config.globalPrefix;
		env.npm_config_local_prefix = config.localPrefix;
		if (cliConf.editor) env.EDITOR = cliConf.editor;
		if (cliConf["node-options"]) env.NODE_OPTIONS = cliConf["node-options"];
		env.npm_config_node_gyp = cliConf["node-gyp"];
		env.npm_config_npm_version = cliConf["npm-version"] || "unknown";
		env.npm_execpath = config.npmBin;
		env.NODE = env.npm_node_execpath = config.execPath;
	};
	module.exports = setEnvs;
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/errors.js
var require_errors$1 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	var ErrInvalidAuth = class extends Error {
		constructor(problems) {
			let message = "Invalid auth configuration found: ";
			message += problems.map((problem) => {
				// istanbul ignore else
				if (problem.action === "delete") return `\`${problem.key}\` is not allowed in ${problem.where} config`;
				else if (problem.action === "rename") return `\`${problem.from}\` must be renamed to \`${problem.to}\` in ${problem.where} config`;
			}).join(", ");
			message += "\nPlease run `npm config fix` to repair your configuration.`";
			super(message);
			this.code = "ERR_INVALID_AUTH";
			this.problems = problems;
		}
	};
	module.exports = { ErrInvalidAuth };
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/type-description.js
var require_type_description = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const typeDefs = require_type_defs();
	const typeDescription = (t) => {
		if (!t || typeof t !== "function" && typeof t !== "object") return t;
		if (Array.isArray(t)) return t.map((t) => typeDescription(t));
		for (const { type, description } of Object.values(typeDefs)) if (type === t) return description || type;
		return t;
	};
	module.exports = (t) => [].concat(typeDescription(t)).filter((t) => t !== void 0);
}));
// ../../node_modules/.pnpm/json-parse-even-better-errors@5.0.0/node_modules/json-parse-even-better-errors/lib/index.js
var require_lib$12 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const INDENT = Symbol.for("indent");
	const NEWLINE = Symbol.for("newline");
	const DEFAULT_NEWLINE = "\n";
	const DEFAULT_INDENT = "  ";
	const BOM = /^\uFEFF/;
	const FORMAT = /^\s*[{[]((?:\r?\n)+)([\s\t]*)/;
	const EMPTY = /^(?:\{\}|\[\])((?:\r?\n)+)?$/;
	const UNEXPECTED_TOKEN = /^Unexpected token '?(.)'?(,)? /i;
	const hexify = (char) => {
		const h = char.charCodeAt(0).toString(16).toUpperCase();
		return `0x${h.length % 2 ? "0" : ""}${h}`;
	};
	const stripBOM = (txt) => String(txt).replace(BOM, "");
	const makeParsedError = (msg, parsing, position = 0) => ({
		message: `${msg} while parsing ${parsing}`,
		position
	});
	const parseError = (e, txt, context = 20) => {
		let msg = e.message;
		if (!txt) return makeParsedError(msg, "empty string");
		const badTokenMatch = msg.match(UNEXPECTED_TOKEN);
		const badIndexMatch = msg.match(/ position\s+(\d+)/i);
		if (badTokenMatch) msg = msg.replace(UNEXPECTED_TOKEN, `Unexpected token ${JSON.stringify(badTokenMatch[1])} (${hexify(badTokenMatch[1])})$2 `);
		let errIdx;
		if (badIndexMatch) errIdx = +badIndexMatch[1];
		else /* istanbul ignore next - doesnt happen in Node 22 */ if (msg.match(/^Unexpected end of JSON.*/i)) errIdx = txt.length - 1;
		if (errIdx == null) return makeParsedError(msg, `'${txt.slice(0, context * 2)}'`);
		const start = errIdx <= context ? 0 : errIdx - context;
		const end = errIdx + context >= txt.length ? txt.length : errIdx + context;
		const slice = `${start ? "..." : ""}${txt.slice(start, end)}${end === txt.length ? "" : "..."}`;
		return makeParsedError(msg, `${txt === slice ? "" : "near "}${JSON.stringify(slice)}`, errIdx);
	};
	var JSONParseError = class extends SyntaxError {
		constructor(er, txt, context, caller) {
			const metadata = parseError(er, txt, context);
			super(metadata.message);
			Object.assign(this, metadata);
			this.code = "EJSONPARSE";
			this.systemError = er;
			Error.captureStackTrace(this, caller || this.constructor);
		}
		get name() {
			return this.constructor.name;
		}
		set name(n) {}
		get [Symbol.toStringTag]() {
			return this.constructor.name;
		}
	};
	const parseJson = (txt, reviver) => {
		const result = JSON.parse(txt, reviver);
		if (result && typeof result === "object") {
			const match = txt.match(EMPTY) || txt.match(FORMAT) || [
				null,
				"",
				""
			];
			result[NEWLINE] = match[1] ?? DEFAULT_NEWLINE;
			result[INDENT] = match[2] ?? DEFAULT_INDENT;
		}
		return result;
	};
	const parseJsonError = (raw, reviver, context) => {
		const txt = stripBOM(raw);
		try {
			return parseJson(txt, reviver);
		} catch (e) {
			if (typeof raw !== "string" && !Buffer.isBuffer(raw)) {
				const msg = Array.isArray(raw) && raw.length === 0 ? "an empty array" : String(raw);
				throw Object.assign(/* @__PURE__ */ new TypeError(`Cannot parse ${msg}`), {
					code: "EJSONPARSE",
					systemError: e
				});
			}
			throw new JSONParseError(e, txt, context, parseJsonError);
		}
	};
	module.exports = parseJsonError;
	parseJsonError.JSONParseError = JSONParseError;
	parseJsonError.noExceptions = (raw, reviver) => {
		try {
			return parseJson(stripBOM(raw), reviver);
		} catch {}
	};
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/update-dependencies.js
var require_update_dependencies = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const depTypes = /* @__PURE__ */ new Set([
		"dependencies",
		"optionalDependencies",
		"devDependencies",
		"peerDependencies"
	]);
	const orderDeps = (content) => {
		for (const type of depTypes) if (content && content[type]) content[type] = Object.keys(content[type]).sort((a, b) => a.localeCompare(b, "en")).reduce((res, key) => {
			res[key] = content[type][key];
			return res;
		}, {});
		return content;
	};
	const updateDependencies = ({ content, originalContent }) => {
		const pkg = orderDeps({ ...content });
		if (pkg.dependencies) {
			if (pkg.optionalDependencies) for (const name of Object.keys(pkg.optionalDependencies)) delete pkg.dependencies[name];
		}
		const result = { ...originalContent };
		for (const type of depTypes) {
			if (pkg[type]) result[type] = pkg[type];
			if (pkg[type] && typeof pkg === "object" && Object.keys(pkg[type]).length === 0) delete result[type];
		}
		const { dependencies: origProd, peerDependencies: origPeer } = originalContent || {};
		const { peerDependencies: newPeer } = result;
		if (origProd && origPeer && newPeer) {
			for (const name of Object.keys(origPeer)) if (origProd[name] !== void 0 && newPeer[name] !== void 0) {
				result.dependencies = result.dependencies || {};
				result.dependencies[name] = newPeer[name];
			}
		}
		return result;
	};
	updateDependencies.knownKeys = depTypes;
	module.exports = updateDependencies;
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/update-scripts.js
var require_update_scripts = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const updateScripts = ({ content, originalContent = {} }) => {
		const newScripts = content.scripts;
		if (!newScripts) return originalContent;
		const hasInvalidScripts = () => Object.entries(newScripts).some(([key, value]) => typeof key !== "string" || typeof value !== "string");
		if (hasInvalidScripts()) throw Object.assign(/* @__PURE__ */ new TypeError("package.json scripts should be a key-value pair of strings."), { code: "ESCRIPTSINVALID" });
		return {
			...originalContent,
			scripts: { ...newScripts }
		};
	};
	module.exports = updateScripts;
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/update-workspaces.js
var require_update_workspaces = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const updateWorkspaces = ({ content, originalContent = {} }) => {
		const newWorkspaces = content.workspaces;
		if (!newWorkspaces) return originalContent;
		const hasInvalidWorkspaces = () => newWorkspaces.some((w) => !(typeof w === "string"));
		if (!newWorkspaces.length || hasInvalidWorkspaces()) throw Object.assign(/* @__PURE__ */ new TypeError("workspaces should be an array of strings."), { code: "EWORKSPACESINVALID" });
		return {
			...originalContent,
			workspaces: [...newWorkspaces]
		};
	};
	module.exports = updateWorkspaces;
}));
// ../../node_modules/.pnpm/hosted-git-info@9.0.3/node_modules/hosted-git-info/lib/hosts.js
var require_hosts = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const maybeJoin = (...args) => args.every((arg) => arg) ? args.join("") : "";
	const maybeEncode = (arg) => arg ? encodeURIComponent(arg) : "";
	const formatHashFragment = (f) => f.toLowerCase().replace(/^\W+/g, "").replace(/(?<!\W)\W+$/, "").replace(/\//g, "").replace(/\W+/g, "-");
	const defaults = {
		sshtemplate: ({ domain, user, project, committish }) => `git@${domain}:${user}/${project}.git${maybeJoin("#", committish)}`,
		sshurltemplate: ({ domain, user, project, committish }) => `git+ssh://git@${domain}/${user}/${project}.git${maybeJoin("#", committish)}`,
		edittemplate: ({ domain, user, project, committish, editpath, path }) => `https://${domain}/${user}/${project}${maybeJoin("/", editpath, "/", maybeEncode(committish || "HEAD"), "/", path)}`,
		browsetemplate: ({ domain, user, project, committish, treepath }) => `https://${domain}/${user}/${project}${maybeJoin("/", treepath, "/", maybeEncode(committish))}`,
		browsetreetemplate: ({ domain, user, project, committish, treepath, path, fragment, hashformat }) => `https://${domain}/${user}/${project}/${treepath}/${maybeEncode(committish || "HEAD")}/${path}${maybeJoin("#", hashformat(fragment || ""))}`,
		browseblobtemplate: ({ domain, user, project, committish, blobpath, path, fragment, hashformat }) => `https://${domain}/${user}/${project}/${blobpath}/${maybeEncode(committish || "HEAD")}/${path}${maybeJoin("#", hashformat(fragment || ""))}`,
		docstemplate: ({ domain, user, project, treepath, committish }) => `https://${domain}/${user}/${project}${maybeJoin("/", treepath, "/", maybeEncode(committish))}#readme`,
		httpstemplate: ({ auth, domain, user, project, committish }) => `git+https://${maybeJoin(auth, "@")}${domain}/${user}/${project}.git${maybeJoin("#", committish)}`,
		filetemplate: ({ domain, user, project, committish, path }) => `https://${domain}/${user}/${project}/raw/${maybeEncode(committish || "HEAD")}/${path}`,
		shortcuttemplate: ({ type, user, project, committish }) => `${type}:${user}/${project}${maybeJoin("#", committish)}`,
		pathtemplate: ({ user, project, committish }) => `${user}/${project}${maybeJoin("#", committish)}`,
		bugstemplate: ({ domain, user, project }) => `https://${domain}/${user}/${project}/issues`,
		hashformat: formatHashFragment
	};
	const hosts = {};
	hosts.github = {
		protocols: [
			"git:",
			"http:",
			"git+ssh:",
			"git+https:",
			"ssh:",
			"https:"
		],
		domain: "github.com",
		treepath: "tree",
		blobpath: "blob",
		editpath: "edit",
		filetemplate: ({ auth, user, project, committish, path }) => `https://${maybeJoin(auth, "@")}raw.githubusercontent.com/${user}/${project}/${maybeEncode(committish || "HEAD")}/${path}`,
		gittemplate: ({ auth, domain, user, project, committish }) => `git://${maybeJoin(auth, "@")}${domain}/${user}/${project}.git${maybeJoin("#", committish)}`,
		tarballtemplate: ({ domain, user, project, committish }) => `https://codeload.${domain}/${user}/${project}/tar.gz/${maybeEncode(committish || "HEAD")}`,
		extract: (url) => {
			let [, user, project, type, committish] = url.pathname.split("/", 5);
			if (type && type !== "tree") return;
			if (!type) committish = url.hash.slice(1);
			if (project && project.endsWith(".git")) project = project.slice(0, -4);
			if (!user || !project) return;
			return {
				user,
				project,
				committish
			};
		}
	};
	hosts.bitbucket = {
		protocols: [
			"git+ssh:",
			"git+https:",
			"ssh:",
			"https:"
		],
		domain: "bitbucket.org",
		treepath: "src",
		blobpath: "src",
		editpath: "?mode=edit",
		edittemplate: ({ domain, user, project, committish, treepath, path, editpath }) => `https://${domain}/${user}/${project}${maybeJoin("/", treepath, "/", maybeEncode(committish || "HEAD"), "/", path, editpath)}`,
		tarballtemplate: ({ domain, user, project, committish }) => `https://${domain}/${user}/${project}/get/${maybeEncode(committish || "HEAD")}.tar.gz`,
		extract: (url) => {
			let [, user, project, aux] = url.pathname.split("/", 4);
			if (["get"].includes(aux)) return;
			if (project && project.endsWith(".git")) project = project.slice(0, -4);
			if (!user || !project) return;
			return {
				user,
				project,
				committish: url.hash.slice(1)
			};
		}
	};
	hosts.gitlab = {
		protocols: [
			"git+ssh:",
			"git+https:",
			"ssh:",
			"https:"
		],
		domain: "gitlab.com",
		treepath: "tree",
		blobpath: "tree",
		editpath: "-/edit",
		tarballtemplate: ({ domain, user, project, committish }) => `https://${domain}/api/v4/projects/${maybeEncode(user + "/" + project)}/repository/archive.tar.gz?sha=${maybeEncode(committish || "HEAD")}`,
		extract: (url) => {
			const path = url.pathname.slice(1);
			if (path.includes("/-/") || path.includes("/archive.tar.gz")) return;
			const segments = path.split("/");
			let project = segments.pop();
			if (project.endsWith(".git")) project = project.slice(0, -4);
			const user = segments.join("/");
			if (!user || !project) return;
			return {
				user,
				project,
				committish: url.hash.slice(1)
			};
		}
	};
	hosts.gist = {
		protocols: [
			"git:",
			"git+ssh:",
			"git+https:",
			"ssh:",
			"https:"
		],
		domain: "gist.github.com",
		editpath: "edit",
		sshtemplate: ({ domain, project, committish }) => `git@${domain}:${project}.git${maybeJoin("#", committish)}`,
		sshurltemplate: ({ domain, project, committish }) => `git+ssh://git@${domain}/${project}.git${maybeJoin("#", committish)}`,
		edittemplate: ({ domain, user, project, committish, editpath }) => `https://${domain}/${user}/${project}${maybeJoin("/", maybeEncode(committish))}/${editpath}`,
		browsetemplate: ({ domain, project, committish }) => `https://${domain}/${project}${maybeJoin("/", maybeEncode(committish))}`,
		browsetreetemplate: ({ domain, project, committish, path, hashformat }) => `https://${domain}/${project}${maybeJoin("/", maybeEncode(committish))}${maybeJoin("#", hashformat(path))}`,
		browseblobtemplate: ({ domain, project, committish, path, hashformat }) => `https://${domain}/${project}${maybeJoin("/", maybeEncode(committish))}${maybeJoin("#", hashformat(path))}`,
		docstemplate: ({ domain, project, committish }) => `https://${domain}/${project}${maybeJoin("/", maybeEncode(committish))}`,
		httpstemplate: ({ domain, project, committish }) => `git+https://${domain}/${project}.git${maybeJoin("#", committish)}`,
		filetemplate: ({ user, project, committish, path }) => `https://gist.githubusercontent.com/${user}/${project}/raw${maybeJoin("/", maybeEncode(committish))}/${path}`,
		shortcuttemplate: ({ type, project, committish }) => `${type}:${project}${maybeJoin("#", committish)}`,
		pathtemplate: ({ project, committish }) => `${project}${maybeJoin("#", committish)}`,
		bugstemplate: ({ domain, project }) => `https://${domain}/${project}`,
		gittemplate: ({ domain, project, committish }) => `git://${domain}/${project}.git${maybeJoin("#", committish)}`,
		tarballtemplate: ({ project, committish }) => `https://codeload.github.com/gist/${project}/tar.gz/${maybeEncode(committish || "HEAD")}`,
		extract: (url) => {
			let [, user, project, aux] = url.pathname.split("/", 4);
			if (aux === "raw") return;
			if (!project) {
				if (!user) return;
				project = user;
				user = null;
			}
			if (project.endsWith(".git")) project = project.slice(0, -4);
			return {
				user,
				project,
				committish: url.hash.slice(1)
			};
		},
		hashformat: function(fragment) {
			return fragment && "file-" + formatHashFragment(fragment);
		}
	};
	hosts.sourcehut = {
		protocols: ["git+ssh:", "https:"],
		domain: "git.sr.ht",
		treepath: "tree",
		blobpath: "tree",
		filetemplate: ({ domain, user, project, committish, path }) => `https://${domain}/${user}/${project}/blob/${maybeEncode(committish) || "HEAD"}/${path}`,
		httpstemplate: ({ domain, user, project, committish }) => `https://${domain}/${user}/${project}${maybeJoin("#", committish)}`,
		tarballtemplate: ({ domain, user, project, committish }) => `https://${domain}/${user}/${project}/archive/${maybeEncode(committish) || "HEAD"}.tar.gz`,
		bugstemplate: () => null,
		extract: (url) => {
			let [, user, project, aux] = url.pathname.split("/", 4);
			if (["archive"].includes(aux)) return;
			if (project && project.endsWith(".git")) project = project.slice(0, -4);
			if (!user || !project) return;
			return {
				user,
				project,
				committish: url.hash.slice(1)
			};
		}
	};
	for (const [name, host] of Object.entries(hosts)) hosts[name] = Object.assign({}, defaults, host);
	module.exports = hosts;
}));
// ../../node_modules/.pnpm/hosted-git-info@9.0.3/node_modules/hosted-git-info/lib/parse-url.js
var require_parse_url = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const url = require("url");
	const lastIndexOfBefore = (str, char, beforeChar) => {
		const startPosition = str.indexOf(beforeChar);
		return str.lastIndexOf(char, startPosition > -1 ? startPosition : 1e400);
	};
	const safeUrl = (u) => {
		try {
			return new url.URL(u);
		} catch {}
	};
	const correctProtocol = (arg, protocols) => {
		const firstColon = arg.indexOf(":");
		const proto = arg.slice(0, firstColon + 1);
		if (Object.prototype.hasOwnProperty.call(protocols, proto)) return arg;
		if (arg.substr(firstColon, 3) === "://") return arg;
		const firstAt = arg.indexOf("@");
		if (firstAt > -1) {
			if (firstAt > firstColon) return `git+ssh://${arg}`;
			else return arg;
		}
		return `${arg.slice(0, firstColon + 1)}//${arg.slice(firstColon + 1)}`;
	};
	const correctUrl = (giturl) => {
		const firstAt = lastIndexOfBefore(giturl, "@", "#");
		const lastColonBeforeHash = lastIndexOfBefore(giturl, ":", "#");
		if (lastColonBeforeHash > firstAt) giturl = giturl.slice(0, lastColonBeforeHash) + "/" + giturl.slice(lastColonBeforeHash + 1);
		if (lastIndexOfBefore(giturl, ":", "#") === -1 && giturl.indexOf("//") === -1) giturl = `git+ssh://${giturl}`;
		return giturl;
	};
	module.exports = (giturl, protocols) => {
		const withProtocol = protocols ? correctProtocol(giturl, protocols) : giturl;
		return safeUrl(withProtocol) || safeUrl(correctUrl(withProtocol));
	};
}));
// ../../node_modules/.pnpm/hosted-git-info@9.0.3/node_modules/hosted-git-info/lib/from-url.js
var require_from_url = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const parseUrl = require_parse_url();
	const isGitHubShorthand = (arg) => {
		const firstHash = arg.indexOf("#");
		const firstSlash = arg.indexOf("/");
		const secondSlash = arg.indexOf("/", firstSlash + 1);
		const firstColon = arg.indexOf(":");
		const firstSpace = /\s/.exec(arg);
		const firstAt = arg.indexOf("@");
		const spaceOnlyAfterHash = !firstSpace || firstHash > -1 && firstSpace.index > firstHash;
		const atOnlyAfterHash = firstAt === -1 || firstHash > -1 && firstAt > firstHash;
		const colonOnlyAfterHash = firstColon === -1 || firstHash > -1 && firstColon > firstHash;
		const secondSlashOnlyAfterHash = secondSlash === -1 || firstHash > -1 && secondSlash > firstHash;
		const hasSlash = firstSlash > 0;
		const doesNotEndWithSlash = firstHash > -1 ? arg[firstHash - 1] !== "/" : !arg.endsWith("/");
		const doesNotStartWithDot = !arg.startsWith(".");
		return spaceOnlyAfterHash && hasSlash && doesNotEndWithSlash && doesNotStartWithDot && atOnlyAfterHash && colonOnlyAfterHash && secondSlashOnlyAfterHash;
	};
	module.exports = (giturl, opts, { gitHosts, protocols }) => {
		if (!giturl) return;
		const correctedUrl = isGitHubShorthand(giturl) ? `github:${giturl}` : giturl;
		const parsed = parseUrl(correctedUrl, protocols);
		if (!parsed) return;
		const gitHostShortcut = gitHosts.byShortcut[parsed.protocol];
		const gitHostDomain = gitHosts.byDomain[parsed.hostname.startsWith("www.") ? parsed.hostname.slice(4) : parsed.hostname];
		const gitHostName = gitHostShortcut || gitHostDomain;
		if (!gitHostName) return;
		const gitHostInfo = gitHosts[gitHostShortcut || gitHostDomain];
		let auth = null;
		if (protocols[parsed.protocol]?.auth && (parsed.username || parsed.password)) auth = `${parsed.username}${parsed.password ? ":" + parsed.password : ""}`;
		let committish = null;
		let user = null;
		let project = null;
		let defaultRepresentation = null;
		try {
			if (gitHostShortcut) {
				let pathname = parsed.pathname.startsWith("/") ? parsed.pathname.slice(1) : parsed.pathname;
				const firstAt = pathname.indexOf("@");
				if (firstAt > -1) pathname = pathname.slice(firstAt + 1);
				const lastSlash = pathname.lastIndexOf("/");
				if (lastSlash > -1) {
					user = decodeURIComponent(pathname.slice(0, lastSlash));
					if (!user) user = null;
					project = decodeURIComponent(pathname.slice(lastSlash + 1));
				} else project = decodeURIComponent(pathname);
				if (project.endsWith(".git")) project = project.slice(0, -4);
				if (parsed.hash) committish = decodeURIComponent(parsed.hash.slice(1));
				defaultRepresentation = "shortcut";
			} else {
				if (!gitHostInfo.protocols.includes(parsed.protocol)) return;
				const segments = gitHostInfo.extract(parsed);
				if (!segments) return;
				user = segments.user && decodeURIComponent(segments.user);
				project = decodeURIComponent(segments.project);
				committish = decodeURIComponent(segments.committish);
				defaultRepresentation = protocols[parsed.protocol]?.name || parsed.protocol.slice(0, -1);
			}
		} catch (err) {
			/* istanbul ignore else */
			if (err instanceof URIError) return;
			else throw err;
		}
		return [
			gitHostName,
			user,
			auth,
			project,
			committish,
			defaultRepresentation,
			opts
		];
	};
}));
// ../../node_modules/.pnpm/hosted-git-info@9.0.3/node_modules/hosted-git-info/lib/index.js
var require_lib$11 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { LRUCache } = require_commonjs$2.require_index_min$1();
	const hosts = require_hosts();
	const fromUrl = require_from_url();
	const parseUrl = require_parse_url();
	const cache = new LRUCache({ max: 1e3 });
	function unknownHostedUrl(url) {
		try {
			const { protocol, hostname, pathname } = new URL(url);
			if (!hostname) return null;
			return `${/(?:git\+)http:$/.test(protocol) ? "http:" : "https:"}//${hostname}${pathname.replace(/\.git$/, "")}`;
		} catch {
			return null;
		}
	}
	var GitHost = class GitHost {
		constructor(type, user, auth, project, committish, defaultRepresentation, opts = {}) {
			Object.assign(this, GitHost.#gitHosts[type], {
				type,
				user,
				auth,
				project,
				committish,
				default: defaultRepresentation,
				opts
			});
		}
		static #gitHosts = {
			byShortcut: {},
			byDomain: {}
		};
		static #protocols = {
			"git+ssh:": { name: "sshurl" },
			"ssh:": { name: "sshurl" },
			"git+https:": {
				name: "https",
				auth: true
			},
			"git:": { auth: true },
			"http:": { auth: true },
			"https:": { auth: true },
			"git+http:": { auth: true }
		};
		static addHost(name, host) {
			GitHost.#gitHosts[name] = host;
			GitHost.#gitHosts.byDomain[host.domain] = name;
			GitHost.#gitHosts.byShortcut[`${name}:`] = name;
			GitHost.#protocols[`${name}:`] = { name };
		}
		static fromUrl(giturl, opts) {
			if (typeof giturl !== "string") return;
			const key = giturl + JSON.stringify(opts || {});
			if (!cache.has(key)) {
				const hostArgs = fromUrl(giturl, opts, {
					gitHosts: GitHost.#gitHosts,
					protocols: GitHost.#protocols
				});
				cache.set(key, hostArgs ? new GitHost(...hostArgs) : void 0);
			}
			return cache.get(key);
		}
		static fromManifest(manifest, opts = {}) {
			if (!manifest || typeof manifest !== "object") return;
			const r = manifest.repository;
			const rurl = r && (typeof r === "string" ? r : typeof r === "object" && typeof r.url === "string" ? r.url : null);
			if (!rurl) throw new Error("no repository");
			const info = rurl && GitHost.fromUrl(rurl.replace(/^git\+/, ""), opts) || null;
			if (info) return info;
			const unk = unknownHostedUrl(rurl);
			return GitHost.fromUrl(unk, opts) || unk;
		}
		static parseUrl(url) {
			return parseUrl(url);
		}
		#fill(template, opts) {
			if (typeof template !== "function") return null;
			const options = {
				...this,
				...this.opts,
				...opts
			};
			if (!options.path) options.path = "";
			if (options.path.startsWith("/")) options.path = options.path.slice(1);
			if (options.noCommittish) options.committish = null;
			const result = template(options);
			return options.noGitPlus && result.startsWith("git+") ? result.slice(4) : result;
		}
		hash() {
			return this.committish ? `#${this.committish}` : "";
		}
		ssh(opts) {
			return this.#fill(this.sshtemplate, opts);
		}
		sshurl(opts) {
			return this.#fill(this.sshurltemplate, opts);
		}
		browse(path, ...args) {
			if (typeof path !== "string") return this.#fill(this.browsetemplate, path);
			if (typeof args[0] !== "string") return this.#fill(this.browsetreetemplate, {
				...args[0],
				path
			});
			return this.#fill(this.browsetreetemplate, {
				...args[1],
				fragment: args[0],
				path
			});
		}
		browseFile(path, ...args) {
			if (typeof args[0] !== "string") return this.#fill(this.browseblobtemplate, {
				...args[0],
				path
			});
			return this.#fill(this.browseblobtemplate, {
				...args[1],
				fragment: args[0],
				path
			});
		}
		docs(opts) {
			return this.#fill(this.docstemplate, opts);
		}
		bugs(opts) {
			return this.#fill(this.bugstemplate, opts);
		}
		https(opts) {
			return this.#fill(this.httpstemplate, opts);
		}
		git(opts) {
			return this.#fill(this.gittemplate, opts);
		}
		shortcut(opts) {
			return this.#fill(this.shortcuttemplate, opts);
		}
		path(opts) {
			return this.#fill(this.pathtemplate, opts);
		}
		tarball(opts) {
			return this.#fill(this.tarballtemplate, {
				...opts,
				noCommittish: false
			});
		}
		file(path, opts) {
			return this.#fill(this.filetemplate, {
				...opts,
				path
			});
		}
		edit(path, opts) {
			return this.#fill(this.edittemplate, {
				...opts,
				path
			});
		}
		getDefaultRepresentation() {
			return this.default;
		}
		toString(opts) {
			if (this.default && typeof this[this.default] === "function") return this[this.default](opts);
			return this.sshurl(opts);
		}
	};
	for (const [name, host] of Object.entries(hosts)) GitHost.addHost(name, host);
	module.exports = GitHost;
}));
// ../../node_modules/.pnpm/spdx-license-ids@3.0.23/node_modules/spdx-license-ids/index.json
var require_spdx_license_ids = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	module.exports = [
		"0BSD",
		"3D-Slicer-1.0",
		"AAL",
		"ADSL",
		"AFL-1.1",
		"AFL-1.2",
		"AFL-2.0",
		"AFL-2.1",
		"AFL-3.0",
		"AGPL-1.0-only",
		"AGPL-1.0-or-later",
		"AGPL-3.0-only",
		"AGPL-3.0-or-later",
		"ALGLIB-Documentation",
		"AMD-newlib",
		"AMDPLPA",
		"AML",
		"AML-glslang",
		"AMPAS",
		"ANTLR-PD",
		"ANTLR-PD-fallback",
		"APAFML",
		"APL-1.0",
		"APSL-1.0",
		"APSL-1.1",
		"APSL-1.2",
		"APSL-2.0",
		"ASWF-Digital-Assets-1.0",
		"ASWF-Digital-Assets-1.1",
		"Abstyles",
		"AdaCore-doc",
		"Adobe-2006",
		"Adobe-Display-PostScript",
		"Adobe-Glyph",
		"Adobe-Utopia",
		"Advanced-Cryptics-Dictionary",
		"Afmparse",
		"Aladdin",
		"Apache-1.0",
		"Apache-1.1",
		"Apache-2.0",
		"App-s2p",
		"Arphic-1999",
		"Artistic-1.0",
		"Artistic-1.0-Perl",
		"Artistic-1.0-cl8",
		"Artistic-2.0",
		"Artistic-dist",
		"Aspell-RU",
		"BOLA-1.1",
		"BSD-1-Clause",
		"BSD-2-Clause",
		"BSD-2-Clause-Darwin",
		"BSD-2-Clause-Patent",
		"BSD-2-Clause-Views",
		"BSD-2-Clause-first-lines",
		"BSD-2-Clause-pkgconf-disclaimer",
		"BSD-3-Clause",
		"BSD-3-Clause-Attribution",
		"BSD-3-Clause-Clear",
		"BSD-3-Clause-HP",
		"BSD-3-Clause-LBNL",
		"BSD-3-Clause-Modification",
		"BSD-3-Clause-No-Military-License",
		"BSD-3-Clause-No-Nuclear-License",
		"BSD-3-Clause-No-Nuclear-License-2014",
		"BSD-3-Clause-No-Nuclear-Warranty",
		"BSD-3-Clause-Open-MPI",
		"BSD-3-Clause-Sun",
		"BSD-3-Clause-Tso",
		"BSD-3-Clause-acpica",
		"BSD-3-Clause-flex",
		"BSD-4-Clause",
		"BSD-4-Clause-Shortened",
		"BSD-4-Clause-UC",
		"BSD-4.3RENO",
		"BSD-4.3TAHOE",
		"BSD-Advertising-Acknowledgement",
		"BSD-Attribution-HPND-disclaimer",
		"BSD-Inferno-Nettverk",
		"BSD-Mark-Modifications",
		"BSD-Protection",
		"BSD-Source-Code",
		"BSD-Source-beginning-file",
		"BSD-Systemics",
		"BSD-Systemics-W3Works",
		"BSL-1.0",
		"BUSL-1.1",
		"Baekmuk",
		"Bahyph",
		"Barr",
		"Beerware",
		"BitTorrent-1.0",
		"BitTorrent-1.1",
		"Bitstream-Charter",
		"Bitstream-Vera",
		"BlueOak-1.0.0",
		"Boehm-GC",
		"Boehm-GC-without-fee",
		"Borceux",
		"Brian-Gladman-2-Clause",
		"Brian-Gladman-3-Clause",
		"Buddy",
		"C-UDA-1.0",
		"CAL-1.0",
		"CAL-1.0-Combined-Work-Exception",
		"CAPEC-tou",
		"CATOSL-1.1",
		"CC-BY-1.0",
		"CC-BY-2.0",
		"CC-BY-2.5",
		"CC-BY-2.5-AU",
		"CC-BY-3.0",
		"CC-BY-3.0-AT",
		"CC-BY-3.0-AU",
		"CC-BY-3.0-DE",
		"CC-BY-3.0-IGO",
		"CC-BY-3.0-NL",
		"CC-BY-3.0-US",
		"CC-BY-4.0",
		"CC-BY-NC-1.0",
		"CC-BY-NC-2.0",
		"CC-BY-NC-2.5",
		"CC-BY-NC-3.0",
		"CC-BY-NC-3.0-DE",
		"CC-BY-NC-4.0",
		"CC-BY-NC-ND-1.0",
		"CC-BY-NC-ND-2.0",
		"CC-BY-NC-ND-2.5",
		"CC-BY-NC-ND-3.0",
		"CC-BY-NC-ND-3.0-DE",
		"CC-BY-NC-ND-3.0-IGO",
		"CC-BY-NC-ND-4.0",
		"CC-BY-NC-SA-1.0",
		"CC-BY-NC-SA-2.0",
		"CC-BY-NC-SA-2.0-DE",
		"CC-BY-NC-SA-2.0-FR",
		"CC-BY-NC-SA-2.0-UK",
		"CC-BY-NC-SA-2.5",
		"CC-BY-NC-SA-3.0",
		"CC-BY-NC-SA-3.0-DE",
		"CC-BY-NC-SA-3.0-IGO",
		"CC-BY-NC-SA-4.0",
		"CC-BY-ND-1.0",
		"CC-BY-ND-2.0",
		"CC-BY-ND-2.5",
		"CC-BY-ND-3.0",
		"CC-BY-ND-3.0-DE",
		"CC-BY-ND-4.0",
		"CC-BY-SA-1.0",
		"CC-BY-SA-2.0",
		"CC-BY-SA-2.0-UK",
		"CC-BY-SA-2.1-JP",
		"CC-BY-SA-2.5",
		"CC-BY-SA-3.0",
		"CC-BY-SA-3.0-AT",
		"CC-BY-SA-3.0-DE",
		"CC-BY-SA-3.0-IGO",
		"CC-BY-SA-4.0",
		"CC-PDDC",
		"CC-PDM-1.0",
		"CC-SA-1.0",
		"CC0-1.0",
		"CDDL-1.0",
		"CDDL-1.1",
		"CDL-1.0",
		"CDLA-Permissive-1.0",
		"CDLA-Permissive-2.0",
		"CDLA-Sharing-1.0",
		"CECILL-1.0",
		"CECILL-1.1",
		"CECILL-2.0",
		"CECILL-2.1",
		"CECILL-B",
		"CECILL-C",
		"CERN-OHL-1.1",
		"CERN-OHL-1.2",
		"CERN-OHL-P-2.0",
		"CERN-OHL-S-2.0",
		"CERN-OHL-W-2.0",
		"CFITSIO",
		"CMU-Mach",
		"CMU-Mach-nodoc",
		"CNRI-Jython",
		"CNRI-Python",
		"CNRI-Python-GPL-Compatible",
		"COIL-1.0",
		"CPAL-1.0",
		"CPL-1.0",
		"CPOL-1.02",
		"CUA-OPL-1.0",
		"Caldera",
		"Caldera-no-preamble",
		"Catharon",
		"ClArtistic",
		"Clips",
		"Community-Spec-1.0",
		"Condor-1.1",
		"Cornell-Lossless-JPEG",
		"Cronyx",
		"Crossword",
		"CryptoSwift",
		"CrystalStacker",
		"Cube",
		"D-FSL-1.0",
		"DEC-3-Clause",
		"DL-DE-BY-2.0",
		"DL-DE-ZERO-2.0",
		"DOC",
		"DRL-1.0",
		"DRL-1.1",
		"DSDP",
		"DocBook-DTD",
		"DocBook-Schema",
		"DocBook-Stylesheet",
		"DocBook-XML",
		"Dotseqn",
		"ECL-1.0",
		"ECL-2.0",
		"EFL-1.0",
		"EFL-2.0",
		"EPICS",
		"EPL-1.0",
		"EPL-2.0",
		"ESA-PL-permissive-2.4",
		"ESA-PL-strong-copyleft-2.4",
		"ESA-PL-weak-copyleft-2.4",
		"EUDatagrid",
		"EUPL-1.0",
		"EUPL-1.1",
		"EUPL-1.2",
		"Elastic-2.0",
		"Entessa",
		"ErlPL-1.1",
		"Eurosym",
		"FBM",
		"FDK-AAC",
		"FSFAP",
		"FSFAP-no-warranty-disclaimer",
		"FSFUL",
		"FSFULLR",
		"FSFULLRSD",
		"FSFULLRWD",
		"FSL-1.1-ALv2",
		"FSL-1.1-MIT",
		"FTL",
		"Fair",
		"Ferguson-Twofish",
		"Frameworx-1.0",
		"FreeBSD-DOC",
		"FreeImage",
		"Furuseth",
		"GCR-docs",
		"GD",
		"GFDL-1.1-invariants-only",
		"GFDL-1.1-invariants-or-later",
		"GFDL-1.1-no-invariants-only",
		"GFDL-1.1-no-invariants-or-later",
		"GFDL-1.1-only",
		"GFDL-1.1-or-later",
		"GFDL-1.2-invariants-only",
		"GFDL-1.2-invariants-or-later",
		"GFDL-1.2-no-invariants-only",
		"GFDL-1.2-no-invariants-or-later",
		"GFDL-1.2-only",
		"GFDL-1.2-or-later",
		"GFDL-1.3-invariants-only",
		"GFDL-1.3-invariants-or-later",
		"GFDL-1.3-no-invariants-only",
		"GFDL-1.3-no-invariants-or-later",
		"GFDL-1.3-only",
		"GFDL-1.3-or-later",
		"GL2PS",
		"GLWTPL",
		"GPL-1.0-only",
		"GPL-1.0-or-later",
		"GPL-2.0-only",
		"GPL-2.0-or-later",
		"GPL-3.0-only",
		"GPL-3.0-or-later",
		"Game-Programming-Gems",
		"Giftware",
		"Glide",
		"Glulxe",
		"Graphics-Gems",
		"Gutmann",
		"HDF5",
		"HIDAPI",
		"HP-1986",
		"HP-1989",
		"HPND",
		"HPND-DEC",
		"HPND-Fenneberg-Livingston",
		"HPND-INRIA-IMAG",
		"HPND-Intel",
		"HPND-Kevlin-Henney",
		"HPND-MIT-disclaimer",
		"HPND-Markus-Kuhn",
		"HPND-Netrek",
		"HPND-Pbmplus",
		"HPND-SMC",
		"HPND-UC",
		"HPND-UC-export-US",
		"HPND-doc",
		"HPND-doc-sell",
		"HPND-export-US",
		"HPND-export-US-acknowledgement",
		"HPND-export-US-modify",
		"HPND-export2-US",
		"HPND-merchantability-variant",
		"HPND-sell-MIT-disclaimer-xserver",
		"HPND-sell-regexpr",
		"HPND-sell-variant",
		"HPND-sell-variant-MIT-disclaimer",
		"HPND-sell-variant-MIT-disclaimer-rev",
		"HPND-sell-variant-critical-systems",
		"HTMLTIDY",
		"HaskellReport",
		"Hippocratic-2.1",
		"IBM-pibs",
		"ICU",
		"IEC-Code-Components-EULA",
		"IJG",
		"IJG-short",
		"IPA",
		"IPL-1.0",
		"ISC",
		"ISC-Veillard",
		"ISO-permission",
		"ImageMagick",
		"Imlib2",
		"Info-ZIP",
		"Inner-Net-2.0",
		"InnoSetup",
		"Intel",
		"Intel-ACPI",
		"Interbase-1.0",
		"JPL-image",
		"JPNIC",
		"JSON",
		"Jam",
		"JasPer-2.0",
		"Kastrup",
		"Kazlib",
		"Knuth-CTAN",
		"LAL-1.2",
		"LAL-1.3",
		"LGPL-2.0-only",
		"LGPL-2.0-or-later",
		"LGPL-2.1-only",
		"LGPL-2.1-or-later",
		"LGPL-3.0-only",
		"LGPL-3.0-or-later",
		"LGPLLR",
		"LOOP",
		"LPD-document",
		"LPL-1.0",
		"LPL-1.02",
		"LPPL-1.0",
		"LPPL-1.1",
		"LPPL-1.2",
		"LPPL-1.3a",
		"LPPL-1.3c",
		"LZMA-SDK-9.11-to-9.20",
		"LZMA-SDK-9.22",
		"Latex2e",
		"Latex2e-translated-notice",
		"Leptonica",
		"LiLiQ-P-1.1",
		"LiLiQ-R-1.1",
		"LiLiQ-Rplus-1.1",
		"Libpng",
		"Linux-OpenIB",
		"Linux-man-pages-1-para",
		"Linux-man-pages-copyleft",
		"Linux-man-pages-copyleft-2-para",
		"Linux-man-pages-copyleft-var",
		"Lucida-Bitmap-Fonts",
		"MIPS",
		"MIT",
		"MIT-0",
		"MIT-CMU",
		"MIT-Click",
		"MIT-Festival",
		"MIT-Khronos-old",
		"MIT-Modern-Variant",
		"MIT-STK",
		"MIT-Wu",
		"MIT-advertising",
		"MIT-enna",
		"MIT-feh",
		"MIT-open-group",
		"MIT-testregex",
		"MITNFA",
		"MMIXware",
		"MMPL-1.0.1",
		"MPEG-SSG",
		"MPL-1.0",
		"MPL-1.1",
		"MPL-2.0",
		"MPL-2.0-no-copyleft-exception",
		"MS-LPL",
		"MS-PL",
		"MS-RL",
		"MTLL",
		"Mackerras-3-Clause",
		"Mackerras-3-Clause-acknowledgment",
		"MakeIndex",
		"Martin-Birgmeier",
		"McPhee-slideshow",
		"Minpack",
		"MirOS",
		"Motosoto",
		"MulanPSL-1.0",
		"MulanPSL-2.0",
		"Multics",
		"Mup",
		"NAIST-2003",
		"NASA-1.3",
		"NBPL-1.0",
		"NCBI-PD",
		"NCGL-UK-2.0",
		"NCL",
		"NCSA",
		"NGPL",
		"NICTA-1.0",
		"NIST-PD",
		"NIST-PD-TNT",
		"NIST-PD-fallback",
		"NIST-Software",
		"NLOD-1.0",
		"NLOD-2.0",
		"NLPL",
		"NOSL",
		"NPL-1.0",
		"NPL-1.1",
		"NPOSL-3.0",
		"NRL",
		"NTIA-PD",
		"NTP",
		"NTP-0",
		"Naumen",
		"NetCDF",
		"Newsletr",
		"Nokia",
		"Noweb",
		"O-UDA-1.0",
		"OAR",
		"OCCT-PL",
		"OCLC-2.0",
		"ODC-By-1.0",
		"ODbL-1.0",
		"OFFIS",
		"OFL-1.0",
		"OFL-1.0-RFN",
		"OFL-1.0-no-RFN",
		"OFL-1.1",
		"OFL-1.1-RFN",
		"OFL-1.1-no-RFN",
		"OGC-1.0",
		"OGDL-Taiwan-1.0",
		"OGL-Canada-2.0",
		"OGL-UK-1.0",
		"OGL-UK-2.0",
		"OGL-UK-3.0",
		"OGTSL",
		"OLDAP-1.1",
		"OLDAP-1.2",
		"OLDAP-1.3",
		"OLDAP-1.4",
		"OLDAP-2.0",
		"OLDAP-2.0.1",
		"OLDAP-2.1",
		"OLDAP-2.2",
		"OLDAP-2.2.1",
		"OLDAP-2.2.2",
		"OLDAP-2.3",
		"OLDAP-2.4",
		"OLDAP-2.5",
		"OLDAP-2.6",
		"OLDAP-2.7",
		"OLDAP-2.8",
		"OLFL-1.3",
		"OML",
		"OPL-1.0",
		"OPL-UK-3.0",
		"OPUBL-1.0",
		"OSC-1.0",
		"OSET-PL-2.1",
		"OSL-1.0",
		"OSL-1.1",
		"OSL-2.0",
		"OSL-2.1",
		"OSL-3.0",
		"OSSP",
		"OpenMDW-1.0",
		"OpenPBS-2.3",
		"OpenSSL",
		"OpenSSL-standalone",
		"OpenVision",
		"PADL",
		"PDDL-1.0",
		"PHP-3.0",
		"PHP-3.01",
		"PPL",
		"PSF-2.0",
		"ParaType-Free-Font-1.3",
		"Parity-6.0.0",
		"Parity-7.0.0",
		"Pixar",
		"Plexus",
		"PolyForm-Noncommercial-1.0.0",
		"PolyForm-Small-Business-1.0.0",
		"PostgreSQL",
		"Python-2.0",
		"Python-2.0.1",
		"QPL-1.0",
		"QPL-1.0-INRIA-2004",
		"Qhull",
		"RHeCos-1.1",
		"RPL-1.1",
		"RPL-1.5",
		"RPSL-1.0",
		"RSA-MD",
		"RSCPL",
		"Rdisc",
		"Ruby",
		"Ruby-pty",
		"SAX-PD",
		"SAX-PD-2.0",
		"SCEA",
		"SGI-B-1.0",
		"SGI-B-1.1",
		"SGI-B-2.0",
		"SGI-OpenGL",
		"SGMLUG-PM",
		"SGP4",
		"SHL-0.5",
		"SHL-0.51",
		"SISSL",
		"SISSL-1.2",
		"SL",
		"SMAIL-GPL",
		"SMLNJ",
		"SMPPL",
		"SNIA",
		"SOFA",
		"SPL-1.0",
		"SSH-OpenSSH",
		"SSH-short",
		"SSLeay-standalone",
		"SSPL-1.0",
		"SUL-1.0",
		"SWL",
		"Saxpath",
		"SchemeReport",
		"Sendmail",
		"Sendmail-8.23",
		"Sendmail-Open-Source-1.1",
		"SimPL-2.0",
		"Sleepycat",
		"Soundex",
		"Spencer-86",
		"Spencer-94",
		"Spencer-99",
		"SugarCRM-1.1.3",
		"Sun-PPP",
		"Sun-PPP-2000",
		"SunPro",
		"Symlinks",
		"TAPR-OHL-1.0",
		"TCL",
		"TCP-wrappers",
		"TGPPL-1.0",
		"TMate",
		"TORQUE-1.1",
		"TOSL",
		"TPDL",
		"TPL-1.0",
		"TTWL",
		"TTYP0",
		"TU-Berlin-1.0",
		"TU-Berlin-2.0",
		"TekHVC",
		"TermReadKey",
		"ThirdEye",
		"TrustedQSL",
		"UCAR",
		"UCL-1.0",
		"UMich-Merit",
		"UPL-1.0",
		"URT-RLE",
		"Ubuntu-font-1.0",
		"UnRAR",
		"Unicode-3.0",
		"Unicode-DFS-2015",
		"Unicode-DFS-2016",
		"Unicode-TOU",
		"UnixCrypt",
		"Unlicense",
		"Unlicense-libtelnet",
		"Unlicense-libwhirlpool",
		"VOSTROM",
		"VSL-1.0",
		"Vim",
		"Vixie-Cron",
		"W3C",
		"W3C-19980720",
		"W3C-20150513",
		"WTFNMFPL",
		"WTFPL",
		"Watcom-1.0",
		"Widget-Workshop",
		"WordNet",
		"Wsuipa",
		"X11",
		"X11-distribute-modifications-variant",
		"X11-no-permit-persons",
		"X11-swapped",
		"XFree86-1.1",
		"XSkat",
		"Xdebug-1.03",
		"Xerox",
		"Xfig",
		"Xnet",
		"YPL-1.0",
		"YPL-1.1",
		"ZPL-1.1",
		"ZPL-2.0",
		"ZPL-2.1",
		"Zed",
		"Zeeff",
		"Zend-2.0",
		"Zimbra-1.3",
		"Zimbra-1.4",
		"Zlib",
		"any-OSI",
		"any-OSI-perl-modules",
		"bcrypt-Solar-Designer",
		"blessing",
		"bzip2-1.0.6",
		"check-cvs",
		"checkmk",
		"copyleft-next-0.3.0",
		"copyleft-next-0.3.1",
		"curl",
		"cve-tou",
		"diffmark",
		"dtoa",
		"dvipdfm",
		"eGenix",
		"etalab-2.0",
		"fwlw",
		"gSOAP-1.3b",
		"generic-xts",
		"gnuplot",
		"gtkbook",
		"hdparm",
		"hyphen-bulgarian",
		"iMatix",
		"jove",
		"libpng-1.6.35",
		"libpng-2.0",
		"libselinux-1.0",
		"libtiff",
		"libutil-David-Nugent",
		"lsof",
		"magaz",
		"mailprio",
		"man2html",
		"metamail",
		"mpi-permissive",
		"mpich2",
		"mplus",
		"ngrep",
		"pkgconf",
		"pnmstitch",
		"psfrag",
		"psutils",
		"python-ldap",
		"radvd",
		"snprintf",
		"softSurfer",
		"ssh-keyscan",
		"swrule",
		"threeparttable",
		"ulem",
		"w3m",
		"wwl",
		"xinetd",
		"xkeyboard-config-Zinoviev",
		"xlock",
		"xpp",
		"xzoom",
		"zlib-acknowledgement"
	];
}));
// ../../node_modules/.pnpm/spdx-license-ids@3.0.23/node_modules/spdx-license-ids/deprecated.json
var require_deprecated = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	module.exports = [
		"AGPL-1.0",
		"AGPL-3.0",
		"BSD-2-Clause-FreeBSD",
		"BSD-2-Clause-NetBSD",
		"GFDL-1.1",
		"GFDL-1.2",
		"GFDL-1.3",
		"GPL-1.0",
		"GPL-2.0",
		"GPL-2.0-with-GCC-exception",
		"GPL-2.0-with-autoconf-exception",
		"GPL-2.0-with-bison-exception",
		"GPL-2.0-with-classpath-exception",
		"GPL-2.0-with-font-exception",
		"GPL-3.0",
		"GPL-3.0-with-GCC-exception",
		"GPL-3.0-with-autoconf-exception",
		"LGPL-2.0",
		"LGPL-2.1",
		"LGPL-3.0",
		"Net-SNMP",
		"Nunit",
		"StandardML-NJ",
		"bzip2-1.0.5",
		"eCos-2.0",
		"wxWindows"
	];
}));
// ../../node_modules/.pnpm/spdx-exceptions@2.5.0/node_modules/spdx-exceptions/index.json
var require_spdx_exceptions = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	module.exports = [
		"389-exception",
		"Asterisk-exception",
		"Autoconf-exception-2.0",
		"Autoconf-exception-3.0",
		"Autoconf-exception-generic",
		"Autoconf-exception-generic-3.0",
		"Autoconf-exception-macro",
		"Bison-exception-1.24",
		"Bison-exception-2.2",
		"Bootloader-exception",
		"Classpath-exception-2.0",
		"CLISP-exception-2.0",
		"cryptsetup-OpenSSL-exception",
		"DigiRule-FOSS-exception",
		"eCos-exception-2.0",
		"Fawkes-Runtime-exception",
		"FLTK-exception",
		"fmt-exception",
		"Font-exception-2.0",
		"freertos-exception-2.0",
		"GCC-exception-2.0",
		"GCC-exception-2.0-note",
		"GCC-exception-3.1",
		"Gmsh-exception",
		"GNAT-exception",
		"GNOME-examples-exception",
		"GNU-compiler-exception",
		"gnu-javamail-exception",
		"GPL-3.0-interface-exception",
		"GPL-3.0-linking-exception",
		"GPL-3.0-linking-source-exception",
		"GPL-CC-1.0",
		"GStreamer-exception-2005",
		"GStreamer-exception-2008",
		"i2p-gpl-java-exception",
		"KiCad-libraries-exception",
		"LGPL-3.0-linking-exception",
		"libpri-OpenH323-exception",
		"Libtool-exception",
		"Linux-syscall-note",
		"LLGPL",
		"LLVM-exception",
		"LZMA-exception",
		"mif-exception",
		"OCaml-LGPL-linking-exception",
		"OCCT-exception-1.0",
		"OpenJDK-assembly-exception-1.0",
		"openvpn-openssl-exception",
		"PS-or-PDF-font-exception-20170817",
		"QPL-1.0-INRIA-2004-exception",
		"Qt-GPL-exception-1.0",
		"Qt-LGPL-exception-1.1",
		"Qwt-exception-1.0",
		"SANE-exception",
		"SHL-2.0",
		"SHL-2.1",
		"stunnel-exception",
		"SWI-exception",
		"Swift-exception",
		"Texinfo-exception",
		"u-boot-exception-2.0",
		"UBDL-exception",
		"Universal-FOSS-exception-1.0",
		"vsftpd-openssl-exception",
		"WxWindows-exception-3.1",
		"x11vnc-openssl-exception"
	];
}));
// ../../node_modules/.pnpm/spdx-expression-parse@4.0.0/node_modules/spdx-expression-parse/scan.js
var require_scan = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	var licenses = [].concat(require_spdx_license_ids()).concat(require_deprecated());
	var exceptions = require_spdx_exceptions();
	module.exports = function(source) {
		var index = 0;
		function hasMore() {
			return index < source.length;
		}
		function read(value) {
			if (value instanceof RegExp) {
				var match = source.slice(index).match(value);
				if (match) {
					index += match[0].length;
					return match[0];
				}
			} else if (source.indexOf(value, index) === index) {
				index += value.length;
				return value;
			}
		}
		function skipWhitespace() {
			read(/[ ]*/);
		}
		function operator() {
			var string;
			var possibilities = [
				/^WITH/i,
				/^AND/i,
				/^OR/i,
				"(",
				")",
				":",
				"+"
			];
			for (var i = 0; i < possibilities.length; i++) {
				string = read(possibilities[i]);
				if (string) break;
			}
			if (string === "+" && index > 1 && source[index - 2] === " ") throw new Error("Space before `+`");
			return string && {
				type: "OPERATOR",
				string: string.toUpperCase()
			};
		}
		function idstring() {
			return read(/[A-Za-z0-9-.]+/);
		}
		function expectIdstring() {
			var string = idstring();
			if (!string) throw new Error("Expected idstring at offset " + index);
			return string;
		}
		function documentRef() {
			if (read("DocumentRef-")) return {
				type: "DOCUMENTREF",
				string: expectIdstring()
			};
		}
		function licenseRef() {
			if (read("LicenseRef-")) return {
				type: "LICENSEREF",
				string: expectIdstring()
			};
		}
		function identifier() {
			var begin = index;
			var string = idstring();
			if (licenses.indexOf(string) !== -1) return {
				type: "LICENSE",
				string
			};
			else if (exceptions.indexOf(string) !== -1) return {
				type: "EXCEPTION",
				string
			};
			index = begin;
		}
		function parseToken() {
			return operator() || documentRef() || licenseRef() || identifier();
		}
		var tokens = [];
		while (hasMore()) {
			skipWhitespace();
			if (!hasMore()) break;
			var token = parseToken();
			if (!token) throw new Error("Unexpected `" + source[index] + "` at offset " + index);
			tokens.push(token);
		}
		return tokens;
	};
}));
// ../../node_modules/.pnpm/spdx-expression-parse@4.0.0/node_modules/spdx-expression-parse/parse.js
var require_parse = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	module.exports = function(tokens) {
		var index = 0;
		function hasMore() {
			return index < tokens.length;
		}
		function token() {
			return hasMore() ? tokens[index] : null;
		}
		function next() {
			if (!hasMore()) throw new Error();
			index++;
		}
		function parseOperator(operator) {
			var t = token();
			if (t && t.type === "OPERATOR" && operator === t.string) {
				next();
				return t.string;
			}
		}
		function parseWith() {
			if (parseOperator("WITH")) {
				var t = token();
				if (t && t.type === "EXCEPTION") {
					next();
					return t.string;
				}
				throw new Error("Expected exception after `WITH`");
			}
		}
		function parseLicenseRef() {
			var begin = index;
			var string = "";
			var t = token();
			if (t.type === "DOCUMENTREF") {
				next();
				string += "DocumentRef-" + t.string + ":";
				if (!parseOperator(":")) throw new Error("Expected `:` after `DocumentRef-...`");
			}
			t = token();
			if (t.type === "LICENSEREF") {
				next();
				string += "LicenseRef-" + t.string;
				return { license: string };
			}
			index = begin;
		}
		function parseLicense() {
			var t = token();
			if (t && t.type === "LICENSE") {
				next();
				var node = { license: t.string };
				if (parseOperator("+")) node.plus = true;
				var exception = parseWith();
				if (exception) node.exception = exception;
				return node;
			}
		}
		function parseParenthesizedExpression() {
			if (!parseOperator("(")) return;
			var expr = parseExpression();
			if (!parseOperator(")")) throw new Error("Expected `)`");
			return expr;
		}
		function parseAtom() {
			return parseParenthesizedExpression() || parseLicenseRef() || parseLicense();
		}
		function makeBinaryOpParser(operator, nextParser) {
			return function parseBinaryOp() {
				var left = nextParser();
				if (!left) return;
				if (!parseOperator(operator)) return left;
				var right = parseBinaryOp();
				if (!right) throw new Error("Expected expression");
				return {
					left,
					conjunction: operator.toLowerCase(),
					right
				};
			};
		}
		var parseExpression = makeBinaryOpParser("OR", makeBinaryOpParser("AND", parseAtom));
		var node = parseExpression();
		if (!node || hasMore()) throw new Error("Syntax error");
		return node;
	};
}));
// ../../node_modules/.pnpm/spdx-expression-parse@4.0.0/node_modules/spdx-expression-parse/index.js
var require_spdx_expression_parse = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	var scan = require_scan();
	var parse = require_parse();
	module.exports = function(source) {
		return parse(scan(source));
	};
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/license.js
var require_license = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const parse = require_spdx_expression_parse();
	function usesLicenseRef(ast) {
		if (Object.hasOwn(ast, "license")) return ast.license.startsWith("LicenseRef") || ast.license.startsWith("DocumentRef");
		else return usesLicenseRef(ast.left) || usesLicenseRef(ast.right);
	}
	module.exports = function licenseValidForNewPackage(argument) {
		if (argument === "UNLICENSED" || argument === "UNLICENCED") return true;
		if (/^SEE LICEN[CS]E IN ./.test(argument)) return true;
		try {
			return !usesLicenseRef(parse(argument));
		} catch {
			return false;
		}
	};
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/normalize-data.js
var require_normalize_data = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { URL } = require("node:url");
	const hostedGitInfo = require_lib$11();
	const validateLicense = require_license();
	const typos = {
		dependancies: "dependencies",
		dependecies: "dependencies",
		depdenencies: "dependencies",
		devEependencies: "devDependencies",
		depends: "dependencies",
		"dev-dependencies": "devDependencies",
		devDependences: "devDependencies",
		devDepenencies: "devDependencies",
		devdependencies: "devDependencies",
		repostitory: "repository",
		repo: "repository",
		prefereGlobal: "preferGlobal",
		hompage: "homepage",
		hampage: "homepage",
		autohr: "author",
		autor: "author",
		contributers: "contributors",
		publicationConfig: "publishConfig",
		script: "scripts"
	};
	const isEmail = (str) => str.includes("@") && str.indexOf("@") < str.lastIndexOf(".");
	function extractDescription(description) {
		const lines = description.trim().split("\n");
		let start = 0;
		while (lines[start]?.trim().match(/^(#|$)/)) start++;
		let end = start + 1;
		while (end < lines.length && lines[end].trim()) end++;
		return lines.slice(start, end).join(" ").trim();
	}
	function stringifyPerson(person) {
		if (typeof person !== "string") {
			const name = person.name || "";
			const u = person.url || person.web;
			const wrappedUrl = u ? " (" + u + ")" : "";
			const e = person.email || person.mail;
			person = name + (e ? " <" + e + ">" : "") + wrappedUrl;
		}
		const matchedName = person.match(/^([^(<]+)/);
		const matchedUrl = person.match(/\(([^()]+)\)/);
		const matchedEmail = person.match(/<([^<>]+)>/);
		const parsed = {};
		if (matchedName?.[0].trim()) parsed.name = matchedName[0].trim();
		if (matchedEmail) parsed.email = matchedEmail[1];
		if (matchedUrl) parsed.url = matchedUrl[1];
		return parsed;
	}
	function normalizeData(data, changes) {
		if (data.description && typeof data.description !== "string") {
			changes?.push(`'description' field should be a string`);
			delete data.description;
		}
		if (data.readme && !data.description && data.readme !== "ERROR: No README data found!") data.description = extractDescription(data.readme);
		if (data.description === void 0) delete data.description;
		if (!data.description) changes?.push("No description");
		if (data.modules) {
			changes?.push(`modules field is deprecated`);
			delete data.modules;
		}
		const files = data.files;
		if (files && !Array.isArray(files)) {
			changes?.push(`Invalid 'files' member`);
			delete data.files;
		} else if (data.files) data.files = data.files.filter(function(file) {
			if (!file || typeof file !== "string") {
				changes?.push(`Invalid filename in 'files' list: ${file}`);
				return false;
			} else return true;
		});
		if (data.man && typeof data.man === "string") data.man = [data.man];
		if (!data.bugs && data.repository?.url) {
			const hosted = hostedGitInfo.fromUrl(data.repository.url);
			if (hosted && hosted.bugs()) data.bugs = { url: hosted.bugs() };
		} else if (data.bugs) {
			if (typeof data.bugs === "string") {
				if (isEmail(data.bugs)) data.bugs = { email: data.bugs };
				else if (URL.canParse(data.bugs)) data.bugs = { url: data.bugs };
				else changes?.push(`Bug string field must be url, email, or {email,url}`);
			} else {
				for (const k in data.bugs) if (["web", "name"].includes(k)) {
					changes?.push(`bugs['${k}'] should probably be bugs['url'].`);
					data.bugs.url = data.bugs[k];
					delete data.bugs[k];
				}
				const oldBugs = data.bugs;
				data.bugs = {};
				if (oldBugs.url) {
					if (URL.canParse(oldBugs.url)) data.bugs.url = oldBugs.url;
					else changes?.push("bugs.url field must be a string url. Deleted.");
				}
				if (oldBugs.email) {
					if (typeof oldBugs.email === "string" && isEmail(oldBugs.email)) data.bugs.email = oldBugs.email;
					else changes?.push("bugs.email field must be a string email. Deleted.");
				}
			}
			if (!data.bugs.email && !data.bugs.url) {
				delete data.bugs;
				changes?.push("Normalized value of bugs field is an empty object. Deleted.");
			}
		}
		if (typeof data.keywords === "string") data.keywords = data.keywords.split(/,\s+/);
		if (data.keywords && !Array.isArray(data.keywords)) {
			delete data.keywords;
			changes?.push(`keywords should be an array of strings`);
		} else if (data.keywords) data.keywords = data.keywords.filter(function(kw) {
			if (typeof kw !== "string" || !kw) {
				changes?.push(`keywords should be an array of strings`);
				return false;
			} else return true;
		});
		const bdd = "bundledDependencies";
		const bd = "bundleDependencies";
		if (data[bdd] && !data[bd]) {
			data[bd] = data[bdd];
			delete data[bdd];
		}
		if (data[bd] && !Array.isArray(data[bd])) {
			changes?.push(`Invalid 'bundleDependencies' list. Must be array of package names`);
			delete data[bd];
		} else if (data[bd]) data[bd] = data[bd].filter(function(filtered) {
			if (!filtered || typeof filtered !== "string") {
				changes?.push(`Invalid bundleDependencies member: ${filtered}`);
				return false;
			} else {
				if (!data.dependencies) data.dependencies = {};
				if (!Object.prototype.hasOwnProperty.call(data.dependencies, filtered)) {
					changes?.push(`Non-dependency in bundleDependencies: ${filtered}`);
					data.dependencies[filtered] = "*";
				}
				return true;
			}
		});
		if (!data.homepage && data.repository && data.repository.url) {
			const hosted = hostedGitInfo.fromUrl(data.repository.url);
			if (hosted) data.homepage = hosted.docs();
		}
		if (data.homepage) {
			if (typeof data.homepage !== "string") {
				changes?.push("homepage field must be a string url. Deleted.");
				delete data.homepage;
			} else if (!URL.canParse(data.homepage)) data.homepage = "http://" + data.homepage;
		}
		if (!data.readme) {
			changes?.push("No README data");
			data.readme = "ERROR: No README data found!";
		}
		const license = data.license || data.licence;
		if (!license) changes?.push("No license field.");
		else if (typeof license !== "string" || license.length < 1 || license.trim() === "") changes?.push("license should be a valid SPDX license expression");
		else if (!validateLicense(license)) changes?.push("license should be a valid SPDX license expression");
		if (data.author) data.author = stringifyPerson(data.author);
		["maintainers", "contributors"].forEach(function(set) {
			if (!Array.isArray(data[set])) return;
			data[set] = data[set].map(stringifyPerson);
		});
		for (const d in typos) if (Object.prototype.hasOwnProperty.call(data, d)) changes?.push(`${d} should probably be ${typos[d]}.`);
	}
	module.exports = { normalizeData };
}));
// ../../node_modules/.pnpm/isexe@4.0.0/node_modules/isexe/dist/commonjs/index.min.js
var require_index_min = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports) => {
	var a = (t, e) => () => (e || t((e = { exports: {} }).exports, e), e.exports);
	var _ = a((i) => {
		"use strict";
		Object.defineProperty(i, "__esModule", { value: !0 });
		i.sync = i.isexe = void 0;
		var M = require("node:fs"), x = require("node:fs/promises"), q = async (t, e = {}) => {
			let { ignoreErrors: r = !1 } = e;
			try {
				return d(await (0, x.stat)(t), e);
			} catch (s) {
				let n = s;
				if (r || n.code === "EACCES") return !1;
				throw n;
			}
		};
		i.isexe = q;
		var m = (t, e = {}) => {
			let { ignoreErrors: r = !1 } = e;
			try {
				return d((0, M.statSync)(t), e);
			} catch (s) {
				let n = s;
				if (r || n.code === "EACCES") return !1;
				throw n;
			}
		};
		i.sync = m;
		var d = (t, e) => t.isFile() && A(t, e), A = (t, e) => {
			let r = e.uid ?? process.getuid?.(), s = e.groups ?? process.getgroups?.() ?? [], n = e.gid ?? process.getgid?.() ?? s[0];
			if (r === void 0 || n === void 0) throw new Error("cannot get uid or gid");
			let u = /* @__PURE__ */ new Set([n, ...s]), c = t.mode, S = t.uid, P = t.gid, f = parseInt("100", 8), l = parseInt("010", 8);
			return !!(c & parseInt("001", 8) || c & l && u.has(P) || c & f && S === r || c & 72 && r === 0);
		};
	});
	var g = a((o) => {
		"use strict";
		Object.defineProperty(o, "__esModule", { value: !0 });
		o.sync = o.isexe = void 0;
		var T = require("node:fs"), I = require("node:fs/promises"), D = require("node:path"), F = async (t, e = {}) => {
			let { ignoreErrors: r = !1 } = e;
			try {
				return y(await (0, I.stat)(t), t, e);
			} catch (s) {
				let n = s;
				if (r || n.code === "EACCES") return !1;
				throw n;
			}
		};
		o.isexe = F;
		var L = (t, e = {}) => {
			let { ignoreErrors: r = !1 } = e;
			try {
				return y((0, T.statSync)(t), t, e);
			} catch (s) {
				let n = s;
				if (r || n.code === "EACCES") return !1;
				throw n;
			}
		};
		o.sync = L;
		var B = (t, e) => {
			let { pathExt: r = process.env.PATHEXT || "" } = e, s = r.split(D.delimiter);
			if (s.indexOf("") !== -1) return !0;
			for (let n of s) {
				let u = n.toLowerCase(), c = t.substring(t.length - u.length).toLowerCase();
				if (u && c === u) return !0;
			}
			return !1;
		}, y = (t, e, r) => t.isFile() && B(e, r);
	});
	var p = a((h) => {
		"use strict";
		Object.defineProperty(h, "__esModule", { value: !0 });
	});
	var v = exports && exports.__createBinding || (Object.create ? (function(t, e, r, s) {
		s === void 0 && (s = r);
		var n = Object.getOwnPropertyDescriptor(e, r);
		(!n || ("get" in n ? !e.__esModule : n.writable || n.configurable)) && (n = {
			enumerable: !0,
			get: function() {
				return e[r];
			}
		}), Object.defineProperty(t, s, n);
	}) : (function(t, e, r, s) {
		s === void 0 && (s = r), t[s] = e[r];
	})), G = exports && exports.__setModuleDefault || (Object.create ? (function(t, e) {
		Object.defineProperty(t, "default", {
			enumerable: !0,
			value: e
		});
	}) : function(t, e) {
		t.default = e;
	}), w = exports && exports.__importStar || (function() {
		var t = function(e) {
			return t = Object.getOwnPropertyNames || function(r) {
				var s = [];
				for (var n in r) Object.prototype.hasOwnProperty.call(r, n) && (s[s.length] = n);
				return s;
			}, t(e);
		};
		return function(e) {
			if (e && e.__esModule) return e;
			var r = {};
			if (e != null) for (var s = t(e), n = 0; n < s.length; n++) s[n] !== "default" && v(r, e, s[n]);
			return G(r, e), r;
		};
	})(), X = exports && exports.__exportStar || function(t, e) {
		for (var r in t) r !== "default" && !Object.prototype.hasOwnProperty.call(e, r) && v(e, t, r);
	};
	Object.defineProperty(exports, "__esModule", { value: !0 });
	exports.sync = exports.isexe = exports.posix = exports.win32 = void 0;
	var E = w(_());
	exports.posix = E;
	var O = w(g());
	exports.win32 = O;
	X(p(), exports);
	var b = (process.env._ISEXE_TEST_PLATFORM_ || process.platform) === "win32" ? O : E;
	exports.isexe = b.isexe;
	exports.sync = b.sync;
}));
// ../../node_modules/.pnpm/which@6.0.1/node_modules/which/lib/index.js
var require_lib$10 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { isexe, sync: isexeSync } = require_index_min();
	const { join, delimiter, sep, posix } = require("path");
	const isWindows = process.platform === "win32";
	/* istanbul ignore next */
	const rSlash = new RegExp(`[${posix.sep}${sep === posix.sep ? "" : sep}]`.replace(/(\\)/g, "\\$1"));
	const rRel = new RegExp(`^\\.${rSlash.source}`);
	const getNotFoundError = (cmd) => Object.assign(/* @__PURE__ */ new Error(`not found: ${cmd}`), { code: "ENOENT" });
	const getPathInfo = (cmd, { path: optPath = process.env.PATH, pathExt: optPathExt = process.env.PATHEXT, delimiter: optDelimiter = delimiter }) => {
		const pathEnv = cmd.match(rSlash) ? [""] : [...isWindows ? [process.cwd()] : [], ...(optPath || /* istanbul ignore next: very unusual */ "").split(optDelimiter)];
		if (isWindows) {
			const pathExtExe = optPathExt || [
				".EXE",
				".CMD",
				".BAT",
				".COM"
			].join(optDelimiter);
			const pathExt = pathExtExe.split(optDelimiter).flatMap((item) => [item, item.toLowerCase()]);
			if (cmd.includes(".") && pathExt[0] !== "") pathExt.unshift("");
			return {
				pathEnv,
				pathExt,
				pathExtExe
			};
		}
		return {
			pathEnv,
			pathExt: [""]
		};
	};
	const getPathPart = (raw, cmd) => {
		const pathPart = /^".*"$/.test(raw) ? raw.slice(1, -1) : raw;
		return (!pathPart && rRel.test(cmd) ? cmd.slice(0, 2) : "") + join(pathPart, cmd);
	};
	const which = async (cmd, opt = {}) => {
		const { pathEnv, pathExt, pathExtExe } = getPathInfo(cmd, opt);
		const found = [];
		for (const envPart of pathEnv) {
			const p = getPathPart(envPart, cmd);
			for (const ext of pathExt) {
				const withExt = p + ext;
				if (await isexe(withExt, {
					pathExt: pathExtExe,
					ignoreErrors: true
				})) {
					if (!opt.all) return withExt;
					found.push(withExt);
				}
			}
		}
		if (opt.all && found.length) return found;
		if (opt.nothrow) return null;
		throw getNotFoundError(cmd);
	};
	const whichSync = (cmd, opt = {}) => {
		const { pathEnv, pathExt, pathExtExe } = getPathInfo(cmd, opt);
		const found = [];
		for (const pathEnvPart of pathEnv) {
			const p = getPathPart(pathEnvPart, cmd);
			for (const ext of pathExt) {
				const withExt = p + ext;
				if (isexeSync(withExt, {
					pathExt: pathExtExe,
					ignoreErrors: true
				})) {
					if (!opt.all) return withExt;
					found.push(withExt);
				}
			}
		}
		if (opt.all && found.length) return found;
		if (opt.nothrow) return null;
		throw getNotFoundError(cmd);
	};
	module.exports = which;
	which.sync = whichSync;
}));
// ../../node_modules/.pnpm/@npmcli+promise-spawn@9.0.1/node_modules/@npmcli/promise-spawn/lib/escape.js
var require_escape = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const cmd = (input, doubleEscape) => {
		if (!input.length) return "\"\"";
		let result;
		if (!/[ \t\n\v"]/.test(input)) result = input;
		else {
			result = "\"";
			for (let i = 0; i <= input.length; ++i) {
				let slashCount = 0;
				while (input[i] === "\\") {
					++i;
					++slashCount;
				}
				if (i === input.length) {
					result += "\\".repeat(slashCount * 2);
					break;
				}
				if (input[i] === "\"") {
					result += "\\".repeat(slashCount * 2 + 1);
					result += input[i];
				} else {
					result += "\\".repeat(slashCount);
					result += input[i];
				}
			}
			result += "\"";
		}
		result = result.replace(/[ !%^&()<>|"]/g, "^$&");
		if (doubleEscape) result = result.replace(/[ !%^&()<>|"]/g, "^$&");
		return result;
	};
	const sh = (input) => {
		if (!input.length) return `''`;
		if (!/[\t\n\r "#$&'()*;<>?\\`|~]/.test(input)) return input;
		return `'${input.replace(/'/g, `'\\''`)}'`.replace(/^(?:'')+(?!$)/, "").replace(/\\'''/g, `\\'`);
	};
	module.exports = {
		cmd,
		sh
	};
}));
// ../../node_modules/.pnpm/@npmcli+promise-spawn@9.0.1/node_modules/@npmcli/promise-spawn/lib/index.js
var require_lib$9 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { spawn } = require("child_process");
	const os = require("os");
	const which = require_lib$10();
	const escape = require_escape();
	const promiseSpawn = (cmd, args, opts = {}, extra = {}) => {
		if (opts.shell) return spawnWithShell(cmd, args, opts, extra);
		let resolve, reject;
		const promise = new Promise((_resolve, _reject) => {
			resolve = _resolve;
			reject = _reject;
		});
		const closeError = /* @__PURE__ */ new Error("command failed");
		const stdout = [];
		const stderr = [];
		const getResult = (result) => ({
			cmd,
			args,
			...result,
			...stdioResult(stdout, stderr, opts),
			...extra
		});
		const rejectWithOpts = (er, erOpts) => {
			const resultError = getResult(erOpts);
			reject(Object.assign(er, resultError));
		};
		const proc = spawn(cmd, args, opts);
		promise.stdin = proc.stdin;
		promise.process = proc;
		proc.on("error", rejectWithOpts);
		if (proc.stdout) {
			proc.stdout.on("data", (c) => stdout.push(c));
			proc.stdout.on("error", rejectWithOpts);
		}
		if (proc.stderr) {
			proc.stderr.on("data", (c) => stderr.push(c));
			proc.stderr.on("error", rejectWithOpts);
		}
		proc.on("close", (code, signal) => {
			if (code || signal) rejectWithOpts(closeError, {
				code,
				signal
			});
			else resolve(getResult({
				code,
				signal
			}));
		});
		return promise;
	};
	const spawnWithShell = (cmd, args, opts, extra) => {
		let command = opts.shell;
		if (command === true)
 // istanbul ignore next
		command = process.platform === "win32" ? process.env.ComSpec || "cmd.exe" : "sh";
		const options = {
			...opts,
			shell: false
		};
		const realArgs = [];
		let script = cmd;
		if (/(?:^|\\)cmd(?:\.exe)?$/i.test(command)) {
			let doubleEscape = false;
			let initialCmd = "";
			let insideQuotes = false;
			for (let i = 0; i < cmd.length; ++i) {
				const char = cmd.charAt(i);
				if (char === " " && !insideQuotes) break;
				initialCmd += char;
				if (char === "\"" || char === "'") insideQuotes = !insideQuotes;
			}
			let pathToInitial;
			try {
				pathToInitial = which.sync(initialCmd, {
					path: options.env && findInObject(options.env, "PATH") || process.env.PATH,
					pathext: options.env && findInObject(options.env, "PATHEXT") || process.env.PATHEXT
				}).toLowerCase();
			} catch (err) {
				pathToInitial = initialCmd.toLowerCase();
			}
			doubleEscape = pathToInitial.endsWith(".cmd") || pathToInitial.endsWith(".bat");
			for (const arg of args) script += ` ${escape.cmd(arg, doubleEscape)}`;
			realArgs.push("/d", "/s", "/c", script);
			options.windowsVerbatimArguments = true;
		} else {
			for (const arg of args) script += ` ${escape.sh(arg)}`;
			realArgs.push("-c", script);
		}
		return promiseSpawn(command, realArgs, options, extra);
	};
	const open = (_args, opts = {}, extra = {}) => {
		const options = {
			...opts,
			shell: true
		};
		const args = [].concat(_args);
		let platform = process.platform;
		if (platform === "linux" && os.release().toLowerCase().includes("microsoft")) {
			platform = "wsl";
			if (!process.env.BROWSER) return Promise.reject(/* @__PURE__ */ new Error("Set the BROWSER environment variable to your desired browser."));
		}
		let command = options.command;
		if (!command) {
			if (platform === "win32") {
				options.shell = process.env.ComSpec;
				command = "start \"\"";
			} else if (platform === "wsl") command = "sensible-browser";
			else if (platform === "darwin") command = "open";
			else command = "xdg-open";
		}
		return spawnWithShell(command, args, options, extra);
	};
	promiseSpawn.open = open;
	const isPipe = (stdio = "pipe", fd) => {
		if (stdio === "pipe" || stdio === null) return true;
		if (Array.isArray(stdio)) return isPipe(stdio[fd], fd);
		return false;
	};
	const stdioResult = (stdout, stderr, { stdioString = true, stdio }) => {
		const result = {
			stdout: null,
			stderr: null
		};
		if (isPipe(stdio, 1)) {
			result.stdout = Buffer.concat(stdout);
			if (stdioString) result.stdout = result.stdout.toString().trim();
		}
		if (isPipe(stdio, 2)) {
			result.stderr = Buffer.concat(stderr);
			if (stdioString) result.stderr = result.stderr.toString().trim();
		}
		return result;
	};
	const findInObject = (obj, key) => {
		key = key.toLowerCase();
		for (const objKey of Object.keys(obj).sort()) if (objKey.toLowerCase() === key) return obj[objKey];
	};
	module.exports = promiseSpawn;
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/errors.js
var require_errors = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const maxRetry = 3;
	var GitError = class extends Error {
		shouldRetry() {
			return false;
		}
	};
	var GitConnectionError = class extends GitError {
		constructor() {
			super("A git connection error occurred");
		}
		shouldRetry(number) {
			return number < maxRetry;
		}
	};
	var GitPathspecError = class extends GitError {
		constructor() {
			super("The git reference could not be found");
		}
	};
	var GitUnknownError = class extends GitError {
		constructor() {
			super("An unknown git error occurred");
		}
	};
	module.exports = {
		GitConnectionError,
		GitPathspecError,
		GitUnknownError
	};
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/make-error.js
var require_make_error = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { GitConnectionError, GitPathspecError, GitUnknownError } = require_errors();
	const connectionErrorRe = new RegExp([
		"remote error: Internal Server Error",
		"The remote end hung up unexpectedly",
		"Connection timed out",
		"Operation timed out",
		"Failed to connect to .* Timed out",
		"Connection reset by peer",
		"SSL_ERROR_SYSCALL",
		"The requested URL returned error: 503"
	].join("|"));
	const missingPathspecRe = /pathspec .* did not match any file\(s\) known to git/;
	function makeError(er) {
		const message = er.stderr;
		let gitEr;
		if (connectionErrorRe.test(message)) gitEr = new GitConnectionError(message);
		else if (missingPathspecRe.test(message)) gitEr = new GitPathspecError(message);
		else gitEr = new GitUnknownError(message);
		return Object.assign(gitEr, er);
	}
	module.exports = makeError;
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/opts.js
var require_opts = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const fs = require("node:fs");
	const os = require("node:os");
	const path = require("node:path");
	const ini = require_ini();
	const gitConfigPath = path.join(os.homedir(), ".gitconfig");
	let cachedConfig = null;
	const loadGitConfig = () => {
		if (cachedConfig === null) try {
			cachedConfig = {};
			if (fs.existsSync(gitConfigPath)) {
				const configContent = fs.readFileSync(gitConfigPath, "utf-8");
				cachedConfig = ini.parse(configContent);
			}
		} catch (error) {
			cachedConfig = {};
		}
		return cachedConfig;
	};
	const checkGitConfigs = () => {
		const config = loadGitConfig();
		return {
			sshCommandSetInConfig: config?.core?.sshCommand !== void 0,
			askPassSetInConfig: config?.core?.askpass !== void 0
		};
	};
	const sshCommandSetInEnv = process.env.GIT_SSH_COMMAND !== void 0;
	const askPassSetInEnv = process.env.GIT_ASKPASS !== void 0;
	const { sshCommandSetInConfig, askPassSetInConfig } = checkGitConfigs();
	const finalGitEnv = {
		...askPassSetInEnv || askPassSetInConfig ? {} : { GIT_ASKPASS: "echo" },
		...sshCommandSetInEnv || sshCommandSetInConfig ? {} : { GIT_SSH_COMMAND: "ssh -oStrictHostKeyChecking=accept-new" }
	};
	module.exports = (opts = {}) => ({
		stdioString: true,
		...opts,
		shell: false,
		env: opts.env || {
			...finalGitEnv,
			...process.env
		}
	});
	module.exports.loadGitConfig = loadGitConfig;
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/which.js
var require_which = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const which = require_lib$10();
	let gitPath;
	try {
		gitPath = which.sync("git");
	} catch {}
	module.exports = (opts = {}) => {
		if (opts.git) return opts.git;
		if (!gitPath || opts.git === false) return Object.assign(/* @__PURE__ */ new Error("No git binary found in $PATH"), { code: "ENOGIT" });
		return gitPath;
	};
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/spawn.js
var require_spawn = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const spawn = require_lib$9();
	const { promiseRetry } = require_commonjs$2.require_lib();
	const { log } = require_commonjs$2.require_lib$1();
	const makeError = require_make_error();
	const makeOpts = require_opts();
	module.exports = (gitArgs, opts = {}) => {
		const gitPath = require_which()(opts);
		if (gitPath instanceof Error) return Promise.reject(gitPath);
		const args = opts.allowReplace || gitArgs[0] === "--no-replace-objects" ? gitArgs : ["--no-replace-objects", ...gitArgs];
		let retryOpts = opts.retry;
		if (retryOpts === null || retryOpts === void 0) retryOpts = {
			retries: opts.fetchRetries || 2,
			factor: opts.fetchRetryFactor || 10,
			maxTimeout: opts.fetchRetryMaxtimeout || 6e4,
			minTimeout: opts.fetchRetryMintimeout || 1e3
		};
		return promiseRetry((retryFn, number) => {
			if (number !== 1) log.silly("git", `Retrying git command: ${args.join(" ")} attempt # ${number}`);
			return spawn(gitPath, args, makeOpts(opts)).catch((er) => {
				const gitError = makeError(er);
				if (!gitError.shouldRetry(number)) throw gitError;
				retryFn(gitError);
			});
		}, retryOpts);
	};
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/lines-to-revs.js
var require_lines_to_revs = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const semver = require_commonjs$2.require_semver();
	module.exports = (lines) => finish(lines.reduce(linesToRevsReducer, {
		versions: {},
		"dist-tags": {},
		refs: {},
		shas: {}
	}));
	const finish = (revs) => distTags(shaList(peelTags(revs)));
	const shaList = (revs) => {
		Object.keys(revs.refs).forEach((ref) => {
			const doc = revs.refs[ref];
			if (!revs.shas[doc.sha]) revs.shas[doc.sha] = [ref];
			else revs.shas[doc.sha].push(ref);
		});
		return revs;
	};
	const peelTags = (revs) => {
		Object.keys(revs.refs).filter((ref) => ref.endsWith("^{}")).forEach((ref) => {
			const peeled = revs.refs[ref];
			const unpeeled = revs.refs[ref.replace(/\^\{\}$/, "")];
			if (unpeeled) {
				unpeeled.sha = peeled.sha;
				delete revs.refs[ref];
			}
		});
		return revs;
	};
	const distTags = (revs) => {
		const HEAD = revs.refs.HEAD || /* istanbul ignore next */ {};
		Object.keys(revs.versions).forEach((v) => {
			const ver = revs.versions[v];
			if (revs.refs.latest && ver.sha === revs.refs.latest.sha) revs["dist-tags"].latest = v;
			else if (ver.sha === HEAD.sha) {
				revs["dist-tags"].HEAD = v;
				if (!revs.refs.latest) revs["dist-tags"].latest = v;
			}
		});
		return revs;
	};
	const refType = (ref) => {
		if (ref.startsWith("refs/tags/")) return "tag";
		if (ref.startsWith("refs/heads/")) return "branch";
		if (ref.startsWith("refs/pull/")) return "pull";
		if (ref === "HEAD") return "head";
		/* istanbul ignore next */
		return "other";
	};
	const lineToRevDoc = (line) => {
		const split = line.trim().split(/\s+/, 2);
		if (split.length < 2) return null;
		const sha = split[0].trim();
		const rawRef = split[1].trim();
		const type = refType(rawRef);
		if (type === "tag") return {
			sha,
			ref: rawRef.slice(10),
			rawRef,
			type
		};
		if (type === "branch") return {
			sha,
			ref: rawRef.slice(11),
			rawRef,
			type
		};
		if (type === "pull") return {
			sha,
			ref: rawRef.slice(5).replace(/\/head$/, ""),
			rawRef,
			type
		};
		if (type === "head") return {
			sha,
			ref: "HEAD",
			rawRef,
			type
		};
		return {
			sha,
			ref: rawRef,
			rawRef,
			type
		};
	};
	const linesToRevsReducer = (revs, line) => {
		const doc = lineToRevDoc(line);
		if (!doc) return revs;
		revs.refs[doc.ref] = doc;
		revs.refs[doc.rawRef] = doc;
		if (doc.type === "tag") {
			const match = !doc.ref.endsWith("^{}") && doc.ref.match(/v?(\d+\.\d+\.\d+(?:[-+].+)?)$/);
			if (match && semver.valid(match[1], true)) revs.versions[semver.clean(match[1], true)] = doc;
		}
		return revs;
	};
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/revs.js
var require_revs = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const spawn = require_spawn();
	const { LRUCache } = require_commonjs$2.require_index_min$1();
	const linesToRevs = require_lines_to_revs();
	const revsCache = new LRUCache({
		max: 100,
		ttl: 3e5
	});
	module.exports = async (repo, opts = {}) => {
		if (!opts.noGitRevCache) {
			const cached = revsCache.get(repo);
			if (cached) return cached;
		}
		const { stdout } = await spawn(["ls-remote", repo], opts);
		const revs = linesToRevs(stdout.trim().split("\n"));
		revsCache.set(repo, revs);
		return revs;
	};
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/utils.js
var require_utils = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports) => {
	const isWindows = (opts) => (opts.fakePlatform || process.platform) === "win32";
	exports.isWindows = isWindows;
}));
// ../../node_modules/.pnpm/validate-npm-package-name@7.0.2/node_modules/validate-npm-package-name/lib/builtin-modules.json
var require_builtin_modules = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	module.exports = [
		"_http_agent",
		"_http_client",
		"_http_common",
		"_http_incoming",
		"_http_outgoing",
		"_http_server",
		"_stream_duplex",
		"_stream_passthrough",
		"_stream_readable",
		"_stream_transform",
		"_stream_wrap",
		"_stream_writable",
		"_tls_common",
		"_tls_wrap",
		"assert",
		"assert/strict",
		"async_hooks",
		"buffer",
		"child_process",
		"cluster",
		"console",
		"constants",
		"crypto",
		"dgram",
		"diagnostics_channel",
		"dns",
		"dns/promises",
		"domain",
		"events",
		"fs",
		"fs/promises",
		"http",
		"http2",
		"https",
		"inspector",
		"inspector/promises",
		"module",
		"net",
		"os",
		"path",
		"path/posix",
		"path/win32",
		"perf_hooks",
		"process",
		"punycode",
		"querystring",
		"readline",
		"readline/promises",
		"repl",
		"stream",
		"stream/consumers",
		"stream/promises",
		"stream/web",
		"string_decoder",
		"sys",
		"timers",
		"timers/promises",
		"tls",
		"trace_events",
		"tty",
		"url",
		"util",
		"util/types",
		"v8",
		"vm",
		"wasi",
		"worker_threads",
		"zlib",
		"node:sea",
		"node:sqlite",
		"node:test",
		"node:test/reporters"
	];
}));
// ../../node_modules/.pnpm/validate-npm-package-name@7.0.2/node_modules/validate-npm-package-name/lib/index.js
var require_lib$8 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const builtins = require_builtin_modules();
	var scopedPackagePattern = /* @__PURE__ */ new RegExp("^(?:@([^/]+?)[/])?([^/]+?)$");
	var exclusionList = ["node_modules", "favicon.ico"];
	function validate(name) {
		var warnings = [];
		var errors = [];
		if (name === null) {
			errors.push("name cannot be null");
			return done(warnings, errors);
		}
		if (name === void 0) {
			errors.push("name cannot be undefined");
			return done(warnings, errors);
		}
		if (typeof name !== "string") {
			errors.push("name must be a string");
			return done(warnings, errors);
		}
		if (!name.length) errors.push("name length must be greater than zero");
		if (name.startsWith(".")) errors.push("name cannot start with a period");
		if (name.startsWith("-")) errors.push("name cannot start with a hyphen");
		if (name.match(/^_/)) errors.push("name cannot start with an underscore");
		if (name.trim() !== name) errors.push("name cannot contain leading or trailing spaces");
		exclusionList.forEach(function(excludedName) {
			if (name.toLowerCase() === excludedName) errors.push(excludedName + " is not a valid package name");
		});
		if (builtins.includes(name.toLowerCase())) warnings.push(name + " is a core module name");
		if (name.length > 214) warnings.push("name can no longer contain more than 214 characters");
		if (name.toLowerCase() !== name) warnings.push("name can no longer contain capital letters");
		if (/[~'!()*]/.test(name.split("/").slice(-1)[0])) warnings.push("name can no longer contain special characters (\"~'!()*\")");
		if (encodeURIComponent(name) !== name) {
			var nameMatch = name.match(scopedPackagePattern);
			if (nameMatch) {
				var user = nameMatch[1];
				var pkg = nameMatch[2];
				if (pkg.startsWith(".")) errors.push("name cannot start with a period");
				if (encodeURIComponent(user) === user && encodeURIComponent(pkg) === pkg) return done(warnings, errors);
			}
			errors.push("name can only contain URL-friendly characters");
		}
		return done(warnings, errors);
	}
	var done = function(warnings, errors) {
		var result = {
			validForNewPackages: errors.length === 0 && warnings.length === 0,
			validForOldPackages: errors.length === 0,
			warnings,
			errors
		};
		if (!result.warnings.length) delete result.warnings;
		if (!result.errors.length) delete result.errors;
		return result;
	};
	module.exports = validate;
}));
// ../../node_modules/.pnpm/npm-package-arg@13.0.2/node_modules/npm-package-arg/lib/npa.js
var require_npa = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const isWindows = process.platform === "win32";
	const { URL } = require("node:url");
	const path = isWindows ? require("node:path/win32") : require("node:path");
	const { homedir } = require("node:os");
	const HostedGit = require_lib$11();
	const semver = require_commonjs$2.require_semver();
	const validatePackageName = require_lib$8();
	const { log } = require_commonjs$2.require_lib$1();
	const hasSlashes = isWindows ? /\\|[/]/ : /[/]/;
	const isURL = /^(?:git[+])?[a-z]+:/i;
	const isGit = /^[^@]+@[^:.]+\.[^:]+:.+$/i;
	const isFileType = /[.](?:tgz|tar\.gz|tar)$/i;
	const isPortNumber = /:[0-9]+(\/|$)/i;
	const isWindowsFile = /^(?:[.]|~[/]|[/\\]|[a-zA-Z]:)/;
	const isPosixFile = /^(?:[.]|~[/]|[/]|[a-zA-Z]:)/;
	const defaultRegistry = "https://registry.npmjs.org";
	function npa(arg, where) {
		let name;
		let spec;
		if (typeof arg === "object") {
			if (arg instanceof Result && (!where || where === arg.where)) return arg;
			else if (arg.name && arg.rawSpec) return npa.resolve(arg.name, arg.rawSpec, where || arg.where);
			else return npa(arg.raw, where || arg.where);
		}
		const nameEndsAt = arg.indexOf("@", 1);
		const namePart = nameEndsAt > 0 ? arg.slice(0, nameEndsAt) : arg;
		if (isURL.test(arg)) spec = arg;
		else if (isGit.test(arg)) spec = `git+ssh://${arg}`;
		else if (!namePart.startsWith("@") && (hasSlashes.test(namePart) || isFileType.test(namePart))) spec = arg;
		else if (nameEndsAt > 0) {
			name = namePart;
			spec = arg.slice(nameEndsAt + 1) || "*";
		} else if (validatePackageName(arg).validForOldPackages) {
			name = arg;
			spec = "*";
		} else spec = arg;
		return resolve(name, spec, where, arg);
	}
	function isFileSpec(spec) {
		if (!spec) return false;
		if (spec.toLowerCase().startsWith("file:")) return true;
		if (isWindows) return isWindowsFile.test(spec);
		return isPosixFile.test(spec);
	}
	function isAliasSpec(spec) {
		if (!spec) return false;
		return spec.toLowerCase().startsWith("npm:");
	}
	function resolve(name, spec, where, arg) {
		const res = new Result({
			raw: arg,
			name,
			rawSpec: spec,
			fromArgument: arg != null
		});
		if (name) res.name = name;
		if (!where) where = process.cwd();
		if (isFileSpec(spec)) return fromFile(res, where);
		else if (isAliasSpec(spec)) return fromAlias(res, where);
		const hosted = HostedGit.fromUrl(spec, {
			noGitPlus: true,
			noCommittish: true
		});
		if (hosted) return fromHostedGit(res, hosted);
		else if (spec && isURL.test(spec)) return fromURL(res);
		else if (spec && (hasSlashes.test(spec) || isFileType.test(spec))) return fromFile(res, where);
		else return fromRegistry(res);
	}
	function toPurl(arg, reg = defaultRegistry) {
		const res = npa(arg);
		if (res.type !== "version") throw invalidPurlType(res.type, res.raw);
		let purl = "pkg:npm/" + res.name.replace(/^@/, "%40") + "@" + res.rawSpec;
		if (reg !== defaultRegistry) purl += "?repository_url=" + reg;
		return purl;
	}
	function invalidPackageName(name, valid, raw) {
		const err = /* @__PURE__ */ new Error(`Invalid package name "${name}" of package "${raw}": ${valid.errors.join("; ")}.`);
		err.code = "EINVALIDPACKAGENAME";
		return err;
	}
	function invalidTagName(name, raw) {
		const err = /* @__PURE__ */ new Error(`Invalid tag name "${name}" of package "${raw}": Tags may not have any characters that encodeURIComponent encodes.`);
		err.code = "EINVALIDTAGNAME";
		return err;
	}
	function invalidPurlType(type, raw) {
		const err = /* @__PURE__ */ new Error(`Invalid type "${type}" of package "${raw}": Purl can only be generated for "version" types.`);
		err.code = "EINVALIDPURLTYPE";
		return err;
	}
	var Result = class {
		constructor(opts) {
			this.type = opts.type;
			this.registry = opts.registry;
			this.where = opts.where;
			if (opts.raw == null) this.raw = opts.name ? `${opts.name}@${opts.rawSpec}` : opts.rawSpec;
			else this.raw = opts.raw;
			this.name = void 0;
			this.escapedName = void 0;
			this.scope = void 0;
			this.rawSpec = opts.rawSpec || "";
			this.saveSpec = opts.saveSpec;
			this.fetchSpec = opts.fetchSpec;
			if (opts.name) this.setName(opts.name);
			this.gitRange = opts.gitRange;
			this.gitCommittish = opts.gitCommittish;
			this.gitSubdir = opts.gitSubdir;
			this.hosted = opts.hosted;
		}
		setName(name) {
			const valid = validatePackageName(name);
			if (!valid.validForOldPackages) throw invalidPackageName(name, valid, this.raw);
			this.name = name;
			this.scope = name[0] === "@" ? name.slice(0, name.indexOf("/")) : void 0;
			this.escapedName = name.replace("/", "%2f");
			return this;
		}
		toString() {
			const full = [];
			if (this.name != null && this.name !== "") full.push(this.name);
			const spec = this.saveSpec || this.fetchSpec || this.rawSpec;
			if (spec != null && spec !== "") full.push(spec);
			return full.length ? full.join("@") : this.raw;
		}
		toJSON() {
			const result = Object.assign({}, this);
			delete result.hosted;
			return result;
		}
	};
	function setGitAttrs(res, committish) {
		if (!committish) {
			res.gitCommittish = null;
			return;
		}
		for (const part of committish.split("::")) {
			if (!part.includes(":")) {
				if (res.gitRange) throw new Error("cannot override existing semver range with a committish");
				if (res.gitCommittish) throw new Error("cannot override existing committish with a second committish");
				res.gitCommittish = part;
				continue;
			}
			const [name, value] = part.split(":");
			if (name === "semver") {
				if (res.gitCommittish) throw new Error("cannot override existing committish with a semver range");
				if (res.gitRange) throw new Error("cannot override existing semver range with a second semver range");
				res.gitRange = decodeURIComponent(value);
				continue;
			}
			if (name === "path") {
				if (res.gitSubdir) throw new Error("cannot override existing path with a second path");
				res.gitSubdir = `/${value}`;
				continue;
			}
			log.warn("npm-package-arg", `ignoring unknown key "${name}"`);
		}
	}
	const encodedPathChars = /* @__PURE__ */ new Map([
		["\0", "%00"],
		["	", "%09"],
		["\n", "%0A"],
		["\r", "%0D"],
		[" ", "%20"],
		["\"", "%22"],
		["#", "%23"],
		["%", "%25"],
		["?", "%3F"],
		["[", "%5B"],
		["\\", isWindows ? "/" : "%5C"],
		["]", "%5D"],
		["^", "%5E"],
		["|", "%7C"],
		["~", "%7E"]
	]);
	function pathToFileURL(str) {
		let result = "";
		for (let i = 0; i < str.length; i++) result = `${result}${encodedPathChars.get(str[i]) ?? str[i]}`;
		if (result.startsWith("file:")) return result;
		return `file:${result}`;
	}
	function fromFile(res, where) {
		res.type = isFileType.test(res.rawSpec) ? "file" : "directory";
		res.where = where;
		let rawSpec = pathToFileURL(res.rawSpec);
		if (rawSpec.startsWith("file:/")) {
			if (/^file:\/\/[^/]/.test(rawSpec)) rawSpec = `file:/${rawSpec.slice(5)}`;
			if (/^\/{1,3}\.\.?(\/|$)/.test(rawSpec.slice(5))) rawSpec = rawSpec.replace(/^file:\/{1,3}/, "file:");
		}
		let resolvedUrl;
		let specUrl;
		try {
			resolvedUrl = new URL(rawSpec, `${pathToFileURL(path.resolve(where))}/`);
			specUrl = new URL(rawSpec);
		} catch (originalError) {
			throw Object.assign(/* @__PURE__ */ new Error("Invalid file: URL, must comply with RFC 8089"), {
				raw: res.rawSpec,
				spec: res,
				where,
				originalError
			});
		}
		let specPath = decodeURIComponent(specUrl.pathname);
		let resolvedPath = decodeURIComponent(resolvedUrl.pathname);
		if (isWindows) {
			specPath = specPath.replace(/^\/+([a-z]:\/)/i, "$1");
			resolvedPath = resolvedPath.replace(/^\/+([a-z]:\/)/i, "$1");
		}
		if (/^\/~(\/|$)/.test(specPath)) {
			res.saveSpec = `file:${specPath.substr(1)}`;
			resolvedPath = path.resolve(homedir(), specPath.substr(3));
		} else if (!path.isAbsolute(rawSpec.slice(5))) res.saveSpec = `file:${path.relative(where, resolvedPath)}`;
		else res.saveSpec = `file:${path.resolve(resolvedPath)}`;
		res.fetchSpec = path.resolve(where, resolvedPath);
		res.saveSpec = res.saveSpec.split("\\").join("/");
		/* istanbul ignore next */
		if (res.saveSpec.startsWith("file://")) res.saveSpec = `file:/${res.saveSpec.slice(7)}`;
		return res;
	}
	function fromHostedGit(res, hosted) {
		res.type = "git";
		res.hosted = hosted;
		res.saveSpec = hosted.toString({
			noGitPlus: false,
			noCommittish: false
		});
		res.fetchSpec = hosted.getDefaultRepresentation() === "shortcut" ? null : hosted.toString();
		setGitAttrs(res, hosted.committish);
		return res;
	}
	function unsupportedURLType(protocol, spec) {
		const err = /* @__PURE__ */ new Error(`Unsupported URL Type "${protocol}": ${spec}`);
		err.code = "EUNSUPPORTEDPROTOCOL";
		return err;
	}
	function fromURL(res) {
		let rawSpec = res.rawSpec;
		res.saveSpec = rawSpec;
		if (rawSpec.startsWith("git+ssh:")) {
			const matched = rawSpec.match(/^git\+ssh:\/\/([^:#]+:[^#]+(?:\.git)?)(?:#(.*))?$/i);
			if (matched && !matched[1].match(isPortNumber)) {
				res.type = "git";
				setGitAttrs(res, matched[2]);
				res.fetchSpec = matched[1];
				return res;
			}
		} else if (rawSpec.startsWith("git+file://")) rawSpec = rawSpec.replace(/\\/g, "/");
		const parsedUrl = new URL(rawSpec);
		switch (parsedUrl.protocol) {
			case "git:":
			case "git+http:":
			case "git+https:":
			case "git+rsync:":
			case "git+ftp:":
			case "git+file:":
			case "git+ssh:":
				res.type = "git";
				setGitAttrs(res, parsedUrl.hash.slice(1));
				if (parsedUrl.protocol === "git+file:" && /^git\+file:\/\/[a-z]:/i.test(rawSpec)) res.fetchSpec = `git+file://${parsedUrl.host.toLowerCase()}:${parsedUrl.pathname}`;
				else {
					parsedUrl.hash = "";
					res.fetchSpec = parsedUrl.toString();
				}
				if (res.fetchSpec.startsWith("git+")) res.fetchSpec = res.fetchSpec.slice(4);
				break;
			case "http:":
			case "https:":
				res.type = "remote";
				res.fetchSpec = res.saveSpec;
				break;
			default: throw unsupportedURLType(parsedUrl.protocol, rawSpec);
		}
		return res;
	}
	function fromAlias(res, where) {
		const subSpec = npa(res.rawSpec.substr(4), where);
		if (subSpec.type === "alias") throw new Error("nested aliases not supported");
		if (!subSpec.registry) throw new Error("aliases only work for registry deps");
		if (!subSpec.name) throw new Error("aliases must have a name");
		res.subSpec = subSpec;
		res.registry = true;
		res.type = "alias";
		res.saveSpec = null;
		res.fetchSpec = null;
		return res;
	}
	function fromRegistry(res) {
		res.registry = true;
		const spec = res.rawSpec.trim();
		res.saveSpec = null;
		res.fetchSpec = spec;
		const version = semver.valid(spec, true);
		const range = semver.validRange(spec, true);
		if (version) res.type = "version";
		else if (range) res.type = "range";
		else {
			if (encodeURIComponent(spec) !== spec) throw invalidTagName(spec, res.raw);
			res.type = "tag";
		}
		return res;
	}
	module.exports = npa;
	module.exports.resolve = resolve;
	module.exports.toPurl = toPurl;
	module.exports.Result = Result;
}));
// ../../node_modules/.pnpm/npm-install-checks@8.0.0/node_modules/npm-install-checks/lib/current-env.js
var require_current_env = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const process = require("node:process");
	const nodeOs = require("node:os");
	const fs = require("node:fs");
	function isMusl(file) {
		return file.includes("libc.musl-") || file.includes("ld-musl-");
	}
	function os() {
		return process.platform;
	}
	function cpu() {
		return process.arch;
	}
	const LDD_PATH = "/usr/bin/ldd";
	function getFamilyFromFilesystem() {
		try {
			const content = fs.readFileSync(LDD_PATH, "utf-8");
			if (content.includes("musl")) return "musl";
			if (content.includes("GNU C Library")) return "glibc";
			return null;
		} catch {
			return;
		}
	}
	function getFamilyFromReport() {
		const originalExclude = process.report.excludeNetwork;
		process.report.excludeNetwork = true;
		const report = process.report.getReport();
		process.report.excludeNetwork = originalExclude;
		if (report.header?.glibcVersionRuntime) family = "glibc";
		else if (Array.isArray(report.sharedObjects) && report.sharedObjects.some(isMusl)) family = "musl";
		else family = null;
		return family;
	}
	let family;
	function libc(osName) {
		if (osName !== "linux") return;
		if (family === void 0) {
			family = getFamilyFromFilesystem();
			if (family === void 0) family = getFamilyFromReport();
		}
		return family;
	}
	function devEngines(env = {}) {
		const osName = env.os || os();
		return {
			cpu: { name: env.cpu || cpu() },
			libc: { name: env.libc || libc(osName) },
			os: {
				name: osName,
				version: env.osVersion || nodeOs.release()
			},
			packageManager: {
				name: "npm",
				version: env.npmVersion
			},
			runtime: {
				name: "node",
				version: env.nodeVersion || process.version
			}
		};
	}
	module.exports = {
		cpu,
		libc,
		os,
		devEngines
	};
}));
// ../../node_modules/.pnpm/npm-install-checks@8.0.0/node_modules/npm-install-checks/lib/dev-engines.js
var require_dev_engines = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const satisfies = require_commonjs$2.require_satisfies();
	const validRange = require_commonjs$2.require_valid();
	const recognizedOnFail = [
		"ignore",
		"warn",
		"error",
		"download"
	];
	const recognizedProperties = [
		"name",
		"version",
		"onFail"
	];
	const recognizedEngines = [
		"packageManager",
		"runtime",
		"cpu",
		"libc",
		"os"
	];
	/** checks a devEngine dependency */
	function checkDependency(wanted, current, opts) {
		const { engine } = opts;
		if (typeof wanted !== "object" || wanted === null || Array.isArray(wanted)) throw new Error(`Invalid non-object value for "${engine}"`);
		const properties = Object.keys(wanted);
		for (const prop of properties) if (!recognizedProperties.includes(prop)) throw new Error(`Invalid property "${prop}" for "${engine}"`);
		if (!properties.includes("name")) throw new Error(`Missing "name" property for "${engine}"`);
		if (typeof wanted.name !== "string") throw new Error(`Invalid non-string value for "name" within "${engine}"`);
		if (typeof current.name !== "string" || current.name === "") throw new Error(`Unable to determine "name" for "${engine}"`);
		if (properties.includes("onFail")) {
			if (typeof wanted.onFail !== "string") throw new Error(`Invalid non-string value for "onFail" within "${engine}"`);
			if (!recognizedOnFail.includes(wanted.onFail)) throw new Error(`Invalid onFail value "${wanted.onFail}" for "${engine}"`);
		}
		if (wanted.name !== current.name) return /* @__PURE__ */ new Error(`Invalid name "${wanted.name}" does not match "${current.name}" for "${engine}"`);
		if (properties.includes("version")) {
			if (typeof wanted.version !== "string") throw new Error(`Invalid non-string value for "version" within "${engine}"`);
			if (typeof current.version !== "string" || current.version === "") throw new Error(`Unable to determine "version" for "${engine}" "${wanted.name}"`);
			if (validRange(wanted.version)) {
				if (!satisfies(current.version, wanted.version, opts.semver)) return /* @__PURE__ */ new Error(`Invalid semver version "${wanted.version}" does not match "${current.version}" for "${engine}"`);
			} else if (wanted.version !== current.version) return /* @__PURE__ */ new Error(`Invalid version "${wanted.version}" does not match "${current.version}" for "${engine}"`);
		}
	}
	/** checks devEngines package property and returns array of warnings / errors */
	function checkDevEngines(wanted, current = {}, opts = {}) {
		if (typeof wanted !== "object" || wanted === null || Array.isArray(wanted)) throw new Error(`Invalid non-object value for "devEngines"`);
		const errors = [];
		for (const engine of Object.keys(wanted)) {
			if (!recognizedEngines.includes(engine)) throw new Error(`Invalid property "devEngines.${engine}"`);
			const dependencyAsAuthored = wanted[engine];
			const dependencies = [dependencyAsAuthored].flat();
			const currentEngine = current[engine] || {};
			if (dependencies.length === 0) continue;
			const depErrors = [];
			for (const dep of dependencies) {
				const result = checkDependency(dep, currentEngine, {
					...opts,
					engine
				});
				if (result) depErrors.push(result);
			}
			if (depErrors.length === dependencies.length) {
				let onFail = dependencies[dependencies.length - 1].onFail || "error";
				if (onFail === "download") onFail = "error";
				const err = Object.assign(/* @__PURE__ */ new Error(`Invalid devEngines.${engine}`), {
					errors: depErrors,
					engine,
					isWarn: onFail === "warn",
					isError: onFail === "error",
					current: currentEngine,
					required: dependencyAsAuthored
				});
				errors.push(err);
			}
		}
		return errors;
	}
	module.exports = { checkDevEngines };
}));
// ../../node_modules/.pnpm/npm-install-checks@8.0.0/node_modules/npm-install-checks/lib/index.js
var require_lib$7 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const semver = require_commonjs$2.require_semver();
	const currentEnv = require_current_env();
	const { checkDevEngines } = require_dev_engines();
	const checkEngine = (target, npmVer, nodeVer, force = false) => {
		const nodev = force ? null : nodeVer;
		const eng = target.engines;
		const opt = { includePrerelease: true };
		if (!eng) return;
		const nodeFail = nodev && eng.node && !semver.satisfies(nodev, eng.node, opt);
		const npmFail = npmVer && eng.npm && !semver.satisfies(npmVer, eng.npm, opt);
		if (nodeFail || npmFail) throw Object.assign(/* @__PURE__ */ new Error("Unsupported engine"), {
			pkgid: target._id,
			current: {
				node: nodeVer,
				npm: npmVer
			},
			required: eng,
			code: "EBADENGINE"
		});
	};
	const checkPlatform = (target, force = false, environment = {}) => {
		if (force) return;
		const os = environment.os || currentEnv.os();
		const cpu = environment.cpu || currentEnv.cpu();
		const libc = environment.libc || currentEnv.libc(os);
		const osOk = target.os ? checkList(os, target.os) : true;
		const cpuOk = target.cpu ? checkList(cpu, target.cpu) : true;
		let libcOk = target.libc ? checkList(libc, target.libc) : true;
		if (target.libc && !libc) libcOk = false;
		if (!osOk || !cpuOk || !libcOk) throw Object.assign(/* @__PURE__ */ new Error("Unsupported platform"), {
			pkgid: target._id,
			current: {
				os,
				cpu,
				libc
			},
			required: {
				os: target.os,
				cpu: target.cpu,
				libc: target.libc
			},
			code: "EBADPLATFORM"
		});
	};
	const checkList = (value, list) => {
		if (typeof list === "string") list = [list];
		if (list.length === 1 && list[0] === "any") return true;
		let negated = 0;
		let match = false;
		for (const entry of list) {
			const negate = entry.charAt(0) === "!";
			const test = negate ? entry.slice(1) : entry;
			if (negate) {
				negated++;
				if (value === test) return false;
			} else match = match || value === test;
		}
		return match || negated === list.length;
	};
	module.exports = {
		checkEngine,
		checkPlatform,
		checkDevEngines,
		currentEnv
	};
}));
// ../../node_modules/.pnpm/npm-normalize-package-bin@5.0.0/node_modules/npm-normalize-package-bin/lib/index.js
var require_lib$6 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { join, basename } = require("path");
	const normalize = (pkg) => !pkg.bin ? removeBin(pkg) : typeof pkg.bin === "string" ? normalizeString(pkg) : Array.isArray(pkg.bin) ? normalizeArray(pkg) : typeof pkg.bin === "object" ? normalizeObject(pkg) : removeBin(pkg);
	const normalizeString = (pkg) => {
		if (!pkg.name) return removeBin(pkg);
		pkg.bin = { [pkg.name]: pkg.bin };
		return normalizeObject(pkg);
	};
	const normalizeArray = (pkg) => {
		pkg.bin = pkg.bin.reduce((acc, k) => {
			acc[basename(k)] = k;
			return acc;
		}, {});
		return normalizeObject(pkg);
	};
	const removeBin = (pkg) => {
		delete pkg.bin;
		return pkg;
	};
	const normalizeObject = (pkg) => {
		const orig = pkg.bin;
		const clean = {};
		let hasBins = false;
		Object.keys(orig).forEach((binKey) => {
			const base = join("/", basename(binKey.replace(/\\|:/g, "/"))).slice(1);
			if (typeof orig[binKey] !== "string" || !base) return;
			const binTarget = join("/", orig[binKey].replace(/\\/g, "/")).replace(/\\/g, "/").slice(1);
			if (!binTarget) return;
			clean[base] = binTarget;
			hasBins = true;
		});
		if (hasBins) pkg.bin = clean;
		else delete pkg.bin;
		return pkg;
	};
	module.exports = normalize;
}));
// ../../node_modules/.pnpm/npm-pick-manifest@11.0.3/node_modules/npm-pick-manifest/lib/index.js
var require_lib$5 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const npa = require_npa();
	const semver = require_commonjs$2.require_semver();
	const { checkEngine } = require_lib$7();
	const normalizeBin = require_lib$6();
	const engineOk = (manifest, npmVersion, nodeVersion) => {
		try {
			checkEngine(manifest, npmVersion, nodeVersion);
			return true;
		} catch (_) {
			return false;
		}
	};
	const isBefore = (verTimes, ver, time) => !verTimes || !verTimes[ver] || Date.parse(verTimes[ver]) <= time;
	const avoidSemverOpt = {
		includePrerelease: true,
		loose: true
	};
	const shouldAvoid = (ver, avoid) => avoid && semver.satisfies(ver, avoid, avoidSemverOpt);
	const decorateAvoid = (result, avoid) => result && shouldAvoid(result.version, avoid) ? {
		...result,
		_shouldAvoid: true
	} : result;
	const pickManifest = (packument, wanted, opts) => {
		const { defaultTag = "latest", before = null, nodeVersion = process.version, npmVersion = null, includeStaged = false, avoid = null, avoidStrict = false } = opts;
		const { name, time: verTimes } = packument;
		const versions = packument.versions || {};
		if (avoidStrict) {
			const looseOpts = {
				...opts,
				avoidStrict: false
			};
			const result = pickManifest(packument, wanted, looseOpts);
			if (!result || !result._shouldAvoid) return result;
			const caret = pickManifest(packument, `^${result.version}`, looseOpts);
			if (!caret || !caret._shouldAvoid) return {
				...caret,
				_outsideDependencyRange: true,
				_isSemVerMajor: false
			};
			const star = pickManifest(packument, "*", looseOpts);
			if (!star || !star._shouldAvoid) return {
				...star,
				_outsideDependencyRange: true,
				_isSemVerMajor: true
			};
			throw Object.assign(/* @__PURE__ */ new Error(`No avoidable versions for ${name}`), {
				code: "ETARGET",
				name,
				wanted,
				avoid,
				before,
				versions: Object.keys(versions)
			});
		}
		const staged = includeStaged && packument.stagedVersions && packument.stagedVersions.versions || {};
		const restricted = packument.policyRestrictions && packument.policyRestrictions.versions || {};
		const time = before && verTimes ? +new Date(before) : 1e400;
		const type = npa.resolve(name, wanted || defaultTag).type;
		const distTags = packument["dist-tags"] || {};
		if (type !== "tag" && type !== "version" && type !== "range") throw new Error("Only tag, version, and range are supported");
		if (wanted && type === "tag") {
			const ver = distTags[wanted];
			if (isBefore(verTimes, ver, time)) return decorateAvoid(versions[ver] || staged[ver] || restricted[ver], avoid);
			else return pickManifest(packument, `<=${ver}`, opts);
		}
		if (wanted && type === "version") {
			const ver = semver.clean(wanted, { loose: true });
			const mani = versions[ver] || staged[ver] || restricted[ver];
			return isBefore(verTimes, ver, time) ? decorateAvoid(mani, avoid) : null;
		}
		const range = type === "range" ? wanted : "*";
		const defaultVer = distTags[defaultTag];
		if (defaultVer && (range === "*" || semver.satisfies(defaultVer, range, { loose: true })) && !restricted[defaultVer] && !shouldAvoid(defaultVer, avoid)) {
			const mani = versions[defaultVer];
			if (mani && isBefore(verTimes, defaultVer, time) && engineOk(mani, npmVersion, nodeVersion) && !mani.deprecated && !staged[defaultVer]) return mani;
		}
		const allEntries = Object.entries(versions).concat(Object.entries(staged)).concat(Object.entries(restricted)).filter(([ver]) => isBefore(verTimes, ver, time));
		if (!allEntries.length) throw Object.assign(/* @__PURE__ */ new Error(`No versions available for ${name}`), {
			code: "ENOVERSIONS",
			name,
			type,
			wanted,
			before,
			versions: Object.keys(versions)
		});
		const sortSemverOpt = { loose: true };
		const entries = allEntries.filter(([ver]) => semver.satisfies(ver, range, { loose: true })).sort((a, b) => {
			const [vera, mania] = a;
			const [verb, manib] = b;
			const notavoida = !shouldAvoid(vera, avoid);
			const notavoidb = !shouldAvoid(verb, avoid);
			const notrestra = !restricted[vera];
			const notrestrb = !restricted[verb];
			const notstagea = !staged[vera];
			const notstageb = !staged[verb];
			const notdepra = !mania.deprecated;
			const notdeprb = !manib.deprecated;
			const enginea = engineOk(mania, npmVersion, nodeVersion);
			const engineb = engineOk(manib, npmVersion, nodeVersion);
			return notavoidb - notavoida || notrestrb - notrestra || notstageb - notstagea || (notdeprb && engineb) - (notdepra && enginea) || engineb - enginea || notdeprb - notdepra || semver.rcompare(vera, verb, sortSemverOpt);
		});
		return decorateAvoid(entries[0] && entries[0][1], avoid);
	};
	module.exports = (packument, wanted, opts = {}) => {
		const mani = pickManifest(packument, wanted, opts);
		const picked = mani && normalizeBin(mani);
		const policyRestrictions = packument.policyRestrictions;
		const restricted = policyRestrictions && policyRestrictions.versions || {};
		if (picked && !restricted[picked.version]) return picked;
		const { before = null, defaultTag = "latest" } = opts;
		const bstr = before ? new Date(before).toLocaleString() : "";
		const { name } = packument;
		const pckg = `${name}@${wanted}` + (before ? ` with a date before ${bstr}` : "");
		const isForbidden = picked && !!restricted[picked.version];
		const polMsg = isForbidden ? policyRestrictions.message : "";
		const msg = !isForbidden ? `No matching version found for ${pckg}.` : `Could not download ${pckg} due to policy violations:\n${polMsg}`;
		const code = isForbidden ? "E403" : "ETARGET";
		throw Object.assign(new Error(msg), {
			code,
			type: npa.resolve(packument.name, wanted).type,
			wanted,
			versions: Object.keys(packument.versions ?? {}),
			name,
			distTags: packument["dist-tags"],
			defaultTag
		});
	};
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/clone.js
var require_clone = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const shallowHosts = /* @__PURE__ */ new Set([
		"github.com",
		"gist.github.com",
		"gitlab.com",
		"bitbucket.com",
		"bitbucket.org"
	]);
	const { parse } = require("url");
	const path = require("path");
	const getRevs = require_revs();
	const spawn = require_spawn();
	const { isWindows } = require_utils();
	const pickManifest = require_lib$5();
	const fs = require("fs/promises");
	module.exports = (repo, ref = "HEAD", target = null, opts = {}) => getRevs(repo, opts).then((revs) => clone(repo, revs, ref, resolveRef(revs, ref, opts), target || defaultTarget(repo, opts.cwd), opts));
	const maybeShallow = (repo, opts) => {
		if (opts.gitShallow === false || opts.gitShallow) return opts.gitShallow;
		return shallowHosts.has(parse(repo).host);
	};
	const defaultTarget = (repo, /* istanbul ignore next */ cwd = process.cwd()) => path.resolve(cwd, path.basename(repo.replace(/[/\\]?\.git$/, "")));
	const clone = (repo, revs, ref, revDoc, target, opts) => {
		if (!revDoc) return unresolved(repo, ref, target, opts);
		if (revDoc.sha === revs.refs.HEAD.sha) return plain(repo, revDoc, target, opts);
		if (revDoc.type === "tag" || revDoc.type === "branch") return branch(repo, revDoc, target, opts);
		return other(repo, revDoc, target, opts);
	};
	const resolveRef = (revs, ref, opts) => {
		const { spec = {} } = opts;
		ref = spec.gitCommittish || ref;
		/* istanbul ignore next - will fail anyway, can't pull */
		if (!revs) return null;
		if (spec.gitRange) return pickManifest(revs, spec.gitRange, opts);
		if (!ref) return revs.refs.HEAD;
		if (revs.refs[ref]) return revs.refs[ref];
		if (revs.shas[ref]) return revs.refs[revs.shas[ref][0]];
		return null;
	};
	const other = (repo, revDoc, target, opts) => {
		const shallow = maybeShallow(repo, opts);
		const fetchOrigin = [
			"fetch",
			"origin",
			revDoc.rawRef
		].concat(shallow ? ["--depth=1"] : []);
		const git = (args) => spawn(args, {
			...opts,
			cwd: target
		});
		return fs.mkdir(target, { recursive: true }).then(() => git(["init"])).then(() => isWindows(opts) ? git([
			"config",
			"--local",
			"--add",
			"core.longpaths",
			"true"
		]) : null).then(() => git([
			"remote",
			"add",
			"origin",
			repo
		])).then(() => git(fetchOrigin)).then(() => git(["checkout", revDoc.sha])).then(() => updateSubmodules(target, opts)).then(() => revDoc.sha);
	};
	const branch = (repo, revDoc, target, opts) => {
		const args = [
			"clone",
			"-b",
			revDoc.ref,
			repo,
			target,
			"--recurse-submodules"
		];
		if (maybeShallow(repo, opts)) args.push("--depth=1");
		if (isWindows(opts)) args.push("--config", "core.longpaths=true");
		return spawn(args, opts).then(() => revDoc.sha);
	};
	const plain = (repo, revDoc, target, opts) => {
		const args = [
			"clone",
			repo,
			target,
			"--recurse-submodules"
		];
		if (maybeShallow(repo, opts)) args.push("--depth=1");
		if (isWindows(opts)) args.push("--config", "core.longpaths=true");
		return spawn(args, opts).then(() => revDoc.sha);
	};
	const updateSubmodules = async (target, opts) => {
		if (!await fs.stat(`${target}/.gitmodules`).then(() => true).catch(() => false)) return null;
		return spawn([
			"submodule",
			"update",
			"-q",
			"--init",
			"--recursive"
		], {
			...opts,
			cwd: target
		});
	};
	const unresolved = (repo, ref, target, opts) => {
		const lp = isWindows(opts) ? ["--config", "core.longpaths=true"] : [];
		const cloneArgs = [
			"clone",
			"--mirror",
			"-q",
			repo,
			target + "/.git"
		];
		const git = (args) => spawn(args, {
			...opts,
			cwd: target
		});
		return fs.mkdir(target, { recursive: true }).then(() => git(cloneArgs.concat(lp))).then(() => git(["init"])).then(() => git(["checkout", ref])).then(() => updateSubmodules(target, opts)).then(() => git([
			"rev-parse",
			"--revs-only",
			"HEAD"
		])).then(({ stdout }) => stdout.trim());
	};
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/is.js
var require_is = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { stat } = require("fs/promises");
	module.exports = ({ cwd = process.cwd() } = {}) => stat(cwd + "/.git").then(() => true, () => false);
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/find.js
var require_find = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const is = require_is();
	const { dirname } = require("path");
	module.exports = async ({ cwd = process.cwd(), root } = {}) => {
		while (true) {
			if (await is({ cwd })) return cwd;
			const next = dirname(cwd);
			if (cwd === root || cwd === next) return null;
			cwd = next;
		}
	};
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/is-clean.js
var require_is_clean = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const spawn = require_spawn();
	module.exports = (opts = {}) => spawn([
		"status",
		"--porcelain=v1",
		"-uno"
	], opts).then((res) => !res.stdout.trim().split(/\r?\n+/).map((l) => l.trim()).filter((l) => l).length);
}));
// ../../node_modules/.pnpm/@npmcli+git@7.0.2/node_modules/@npmcli/git/lib/index.js
var require_lib$4 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	module.exports = {
		clone: require_clone(),
		revs: require_revs(),
		spawn: require_spawn(),
		is: require_is(),
		find: require_find(),
		isClean: require_is_clean(),
		errors: require_errors()
	};
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/normalize.js
var require_normalize = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const valid = require_commonjs$2.require_valid$1();
	const clean = require_commonjs$2.require_clean();
	const fs = require("node:fs/promises");
	const path = require("node:path");
	const { log } = require_commonjs$2.require_lib$1();
	const moduleBuiltin = require("node:module");
	/**
	* @type {import('hosted-git-info')}
	*/
	let _hostedGitInfo;
	function lazyHostedGitInfo() {
		if (!_hostedGitInfo) _hostedGitInfo = require_lib$11();
		return _hostedGitInfo;
	}
	/**
	* @type {import('glob').glob}
	*/
	let _glob;
	function lazyLoadGlob() {
		if (!_glob) _glob = require_commonjs$2.require_index_min().glob;
		return _glob;
	}
	function normalizePackageBin(pkg, changes) {
		if (pkg.bin) {
			if (typeof pkg.bin === "string" && pkg.name) {
				changes?.push("\"bin\" was converted to an object");
				pkg.bin = { [pkg.name]: pkg.bin };
			} else if (Array.isArray(pkg.bin)) {
				changes?.push("\"bin\" was converted to an object");
				pkg.bin = pkg.bin.reduce((acc, k) => {
					acc[path.basename(k)] = k;
					return acc;
				}, {});
			}
			if (typeof pkg.bin === "object") {
				for (const binKey in pkg.bin) {
					if (typeof pkg.bin[binKey] !== "string") {
						delete pkg.bin[binKey];
						changes?.push(`removed invalid "bin[${binKey}]"`);
						continue;
					}
					const base = path.basename(secureAndUnixifyPath(binKey));
					if (!base) {
						delete pkg.bin[binKey];
						changes?.push(`removed invalid "bin[${binKey}]"`);
						continue;
					}
					const binTarget = secureAndUnixifyPath(pkg.bin[binKey]);
					if (!binTarget) {
						delete pkg.bin[binKey];
						changes?.push(`removed invalid "bin[${binKey}]"`);
						continue;
					}
					if (base !== binKey) {
						delete pkg.bin[binKey];
						changes?.push(`"bin[${binKey}]" was renamed to "bin[${base}]"`);
					}
					if (binTarget !== pkg.bin[binKey]) changes?.push(`"bin[${base}]" script name ${binTarget} was invalid and removed`);
					pkg.bin[base] = binTarget;
				}
				if (Object.keys(pkg.bin).length === 0) {
					changes?.push("empty \"bin\" was removed");
					delete pkg.bin;
				}
				return pkg;
			}
		}
		delete pkg.bin;
	}
	function normalizePackageMan(pkg, changes) {
		if (pkg.man) {
			const mans = [];
			for (const man of Array.isArray(pkg.man) ? pkg.man : [pkg.man]) if (typeof man !== "string") changes?.push(`removed invalid "man [${man}]"`);
			else mans.push(secureAndUnixifyPath(man));
			if (!mans.length) changes?.push("empty \"man\" was removed");
			else {
				pkg.man = mans;
				return pkg;
			}
		}
		delete pkg.man;
	}
	function isCorrectlyEncodedName(spec) {
		return !spec.match(/[/@\s+%:]/) && spec === encodeURIComponent(spec);
	}
	function isValidScopedPackageName(spec) {
		if (spec.charAt(0) !== "@") return false;
		const rest = spec.slice(1).split("/");
		if (rest.length !== 2) return false;
		return rest[0] && rest[1] && rest[0] === encodeURIComponent(rest[0]) && rest[1] === encodeURIComponent(rest[1]);
	}
	function unixifyPath(ref) {
		return ref.replace(/\\|:/g, "/");
	}
	function secureAndUnixifyPath(ref) {
		const secured = unixifyPath(path.join(".", path.join("/", unixifyPath(ref))));
		return secured.startsWith("./") ? "" : secured;
	}
	function syncSteps(pkg, { strict, steps, changes, allowLegacyCase }) {
		const data = pkg.content;
		const pkgId = `${data.name ?? ""}@${data.version ?? ""}`;
		if (steps.includes("fixName") || steps.includes("fixNameField") || steps.includes("normalizeData")) {
			if (!data.name && !strict) {
				changes?.push("Missing \"name\" field was set to an empty string");
				data.name = "";
			} else {
				if (typeof data.name !== "string") throw new Error("name field must be a string.");
				if (!strict) {
					const name = data.name.trim();
					if (data.name !== name) {
						changes?.push(`Whitespace was trimmed from "name"`);
						data.name = name;
					}
				}
				if (data.name.startsWith(".") || !(isValidScopedPackageName(data.name) || isCorrectlyEncodedName(data.name)) || strict && !allowLegacyCase && data.name !== data.name.toLowerCase() || data.name.toLowerCase() === "node_modules" || data.name.toLowerCase() === "favicon.ico") throw new Error("Invalid name: " + JSON.stringify(data.name));
			}
		}
		if (steps.includes("fixName")) {
			if (moduleBuiltin.builtinModules.includes(data.name)) log.warn("package-json", pkgId, `Package name "${data.name}" conflicts with a Node.js built-in module name`);
		}
		if (steps.includes("fixVersionField") || steps.includes("normalizeData")) {
			const loose = !strict;
			if (!data.version) data.version = "";
			else {
				if (!valid(data.version, loose)) throw new Error(`Invalid version: "${data.version}"`);
				const version = clean(data.version, loose);
				if (version !== data.version) {
					changes?.push(`"version" was cleaned and set to "${version}"`);
					data.version = version;
				}
			}
		}
		if (steps.includes("_attributes")) {
			for (const key in data) if (key.startsWith("_")) {
				changes?.push(`"${key}" was removed`);
				delete pkg.content[key];
			}
		}
		if (steps.includes("_id")) {
			if (data.name && data.version) {
				changes?.push(`"_id" was set to ${pkgId}`);
				data._id = pkgId;
			}
		}
		if (steps.includes("bundledDependencies")) {
			if (data.bundleDependencies === void 0 && data.bundledDependencies !== void 0) {
				data.bundleDependencies = data.bundledDependencies;
				changes?.push(`Deleted incorrect "bundledDependencies"`);
			}
			delete data.bundledDependencies;
		}
		if (steps.includes("bundleDependencies")) {
			const bd = data.bundleDependencies;
			if (bd === false && !steps.includes("bundleDependenciesDeleteFalse")) {
				changes?.push(`"bundleDependencies" was changed from "false" to "[]"`);
				data.bundleDependencies = [];
			} else if (bd === true) {
				changes?.push(`"bundleDependencies" was auto-populated from "dependencies"`);
				data.bundleDependencies = Object.keys(data.dependencies || {});
			} else if (bd && typeof bd === "object") {
				if (!Array.isArray(bd)) {
					changes?.push(`"bundleDependencies" was changed from an object to an array`);
					data.bundleDependencies = Object.keys(bd);
				}
			} else if ("bundleDependencies" in data) {
				changes?.push(`"bundleDependencies" was removed`);
				delete data.bundleDependencies;
			}
		}
		if (steps.includes("optionalDedupe")) {
			if (data.dependencies && data.optionalDependencies && typeof data.optionalDependencies === "object") {
				for (const name in data.optionalDependencies) {
					changes?.push(`optionalDependencies."${name}" was removed`);
					delete data.dependencies[name];
				}
				if (!Object.keys(data.dependencies).length) {
					changes?.push(`Empty "optionalDependencies" was removed`);
					delete data.dependencies;
				}
			}
		}
		if ((steps.includes("scripts") || steps.includes("scriptpath")) && data.scripts !== void 0) {
			const spre = /^(\.[/\\])?node_modules[/\\].bin[\\/]/;
			if (typeof data.scripts === "object") {
				for (const name in data.scripts) if (typeof data.scripts[name] !== "string") {
					delete data.scripts[name];
					changes?.push(`Invalid scripts."${name}" was removed`);
				} else if (steps.includes("scriptpath") && spre.test(data.scripts[name])) {
					data.scripts[name] = data.scripts[name].replace(spre, "");
					changes?.push(`scripts entry "${name}" was fixed to remove node_modules/.bin reference`);
				}
			} else {
				changes?.push(`Removed invalid "scripts"`);
				delete data.scripts;
			}
		}
		if (steps.includes("funding")) {
			if (data.funding && typeof data.funding === "string") {
				data.funding = { url: data.funding };
				changes?.push(`"funding" was changed to an object with a url attribute`);
			}
		}
		if (steps.includes("fixRepositoryField") || steps.includes("normalizeData")) {
			if (data.repositories) {
				changes?.push(`"repository" was set to the first entry in "repositories" (${data.repository})`);
				data.repository = data.repositories[0];
			}
			if (data.repository) {
				if (typeof data.repository === "string") {
					changes?.push("\"repository\" was changed from a string to an object");
					data.repository = {
						type: "git",
						url: data.repository
					};
				}
				if (data.repository.url) {
					const hosted = lazyHostedGitInfo().fromUrl(data.repository.url);
					let r;
					if (hosted) {
						if (hosted.getDefaultRepresentation() === "shortcut") r = hosted.https();
						else r = hosted.toString();
						if (r !== data.repository.url) {
							changes?.push(`"repository.url" was normalized to "${r}"`);
							data.repository.url = r;
						}
					}
				}
			}
		}
		if (steps.includes("fixDependencies") || steps.includes("normalizeData")) {
			for (const type of [
				"dependencies",
				"devDependencies",
				"optionalDependencies"
			]) if (data[type]) {
				let secondWarning = true;
				if (typeof data[type] === "string") {
					changes?.push(`"${type}" was converted from a string into an object`);
					data[type] = data[type].trim().split(/[\n\r\s\t ,]+/);
					secondWarning = false;
				}
				if (Array.isArray(data[type])) {
					if (secondWarning) changes?.push(`"${type}" was converted from an array into an object`);
					const o = {};
					for (const d of data[type]) if (typeof d === "string") {
						const dep = d.trim().split(/(:?[@\s><=])/);
						const dn = dep.shift();
						o[dn] = dep.join("").replace(/^@/, "").trim();
					}
					data[type] = o;
				}
			}
			for (const deps of ["dependencies", "devDependencies"]) if (deps in data) {
				if (!data[deps] || typeof data[deps] !== "object") {
					changes?.push(`Removed invalid "${deps}"`);
					delete data[deps];
				} else for (const d in data[deps]) {
					if (typeof data[deps][d] !== "string") {
						changes?.push(`Removed invalid "${deps}.${d}"`);
						delete data[deps][d];
					}
					const hosted = lazyHostedGitInfo().fromUrl(data[deps][d])?.toString();
					if (hosted && hosted !== data[deps][d]) {
						changes?.push(`Normalized git reference to "${deps}.${d}"`);
						data[deps][d] = hosted.toString();
					}
				}
			}
		}
		if (steps.includes("normalizeData")) {
			const { normalizeData } = require_normalize_data();
			normalizeData(data, changes);
		}
	}
	async function asyncSteps(pkg, { steps, root, changes }) {
		const data = pkg.content;
		const scripts = data.scripts || {};
		const pkgId = `${data.name ?? ""}@${data.version ?? ""}`;
		if (steps.includes("gypfile")) {
			if (!scripts.install && !scripts.preinstall && data.gypfile !== false) {
				if ((await lazyLoadGlob()("*.gyp", { cwd: pkg.path })).length) {
					scripts.install = "node-gyp rebuild";
					data.scripts = scripts;
					data.gypfile = true;
					changes?.push(`"scripts.install" was set to "node-gyp rebuild"`);
					changes?.push(`"gypfile" was set to "true"`);
				}
			}
		}
		if (steps.includes("serverjs") && !scripts.start) try {
			await fs.access(path.join(pkg.path, "server.js"));
			scripts.start = "node server.js";
			data.scripts = scripts;
			changes?.push("\"scripts.start\" was set to \"node server.js\"");
		} catch {}
		if (steps.includes("authors") && !data.contributors) try {
			data.contributors = (await fs.readFile(path.join(pkg.path, "AUTHORS"), "utf8")).split(/\r?\n/g).map((line) => line.replace(/^\s*#.*$/, "").trim()).filter((line) => line);
			changes?.push("\"contributors\" was auto-populated with the contents of the \"AUTHORS\" file");
		} catch {}
		if (steps.includes("readme") && !data.readme) {
			const mdre = /\.m?a?r?k?d?o?w?n?$/i;
			const files = await lazyLoadGlob()("{README,README.*}", {
				cwd: pkg.path,
				nocase: true,
				mark: true
			});
			let readmeFile;
			for (const file of files) if (!file.endsWith(path.sep)) {
				if (file.match(mdre)) {
					readmeFile = file;
					break;
				}
				if (file.endsWith("README")) readmeFile = file;
			}
			if (readmeFile) {
				data.readme = await fs.readFile(path.join(pkg.path, readmeFile), "utf8");
				data.readmeFilename = readmeFile;
				changes?.push(`"readme" was set to the contents of ${readmeFile}`);
				changes?.push(`"readmeFilename" was set to ${readmeFile}`);
			}
			if (!data.readme) data.readme = "ERROR: No README data found!";
		}
		if (steps.includes("mans")) {
			if (data.directories?.man && !data.man) {
				const manDir = secureAndUnixifyPath(data.directories.man);
				const cwd = path.resolve(pkg.path, manDir);
				data.man = (await lazyLoadGlob()("**/*.[0-9]", { cwd })).map((man) => path.relative(pkg.path, path.join(cwd, man)).split(path.sep).join("/"));
			}
			normalizePackageMan(data, changes);
		}
		if (steps.includes("binDir") && data.directories?.bin && !data.bin && pkg.path) {
			const binPath = secureAndUnixifyPath(data.directories.bin);
			data.bin = (await lazyLoadGlob()("**", { cwd: path.resolve(pkg.path, binPath) })).reduce((acc, binFile) => {
				if (binFile && !binFile.startsWith(".")) {
					const binName = path.basename(binFile);
					acc[binName] = `${binPath}/${secureAndUnixifyPath(binFile)}`;
				}
				return acc;
			}, {});
		} else if (steps.includes("bin") || steps.includes("binDir") || steps.includes("binRefs")) normalizePackageBin(data, changes);
		if (steps.includes("gitHead") && !data.gitHead) {
			const gitRoot = await require_lib$4().find({
				cwd: pkg.path,
				root
			});
			let head;
			if (gitRoot) try {
				head = await fs.readFile(path.resolve(gitRoot, ".git/HEAD"), "utf8");
			} catch (err) {}
			let headData;
			if (head) {
				if (head.startsWith("ref: ")) {
					const headRef = head.replace(/^ref: /, "").trim();
					const headFile = path.resolve(gitRoot, ".git", headRef);
					try {
						headData = await fs.readFile(headFile, "utf8");
						headData = headData.replace(/^ref: /, "").trim();
					} catch (err) {}
					if (!headData) {
						const packFile = path.resolve(gitRoot, ".git/packed-refs");
						try {
							let refs = await fs.readFile(packFile, "utf8");
							if (refs) {
								refs = refs.split("\n");
								for (let i = 0; i < refs.length; i++) {
									const match = refs[i].match(/^([0-9a-f]{40}) (.+)$/);
									if (match && match[2].trim() === headRef) {
										headData = match[1];
										break;
									}
								}
							}
						} catch {}
					}
				} else headData = head.trim();
			}
			if (headData) data.gitHead = headData;
		}
		if (steps.includes("fillTypes")) {
			const index = data.main || "index.js";
			if (typeof index !== "string") throw new TypeError("The \"main\" attribute must be of type string.");
			const dts = `./${path.join(path.dirname(index), path.basename(index, path.extname(index)))}.d.ts`;
			if (!("types" in data || "typings" in data)) try {
				await fs.access(path.join(pkg.path, dts));
				data.types = dts.split(path.sep).join("/");
			} catch {}
		}
		if (steps.includes("binRefs") && data.bin instanceof Object) for (const key in data.bin) try {
			await fs.access(path.resolve(pkg.path, data.bin[key]));
		} catch {
			log.warn("package-json", pkgId, `No bin file found at ${data.bin[key]}`);
		}
	}
	async function normalize(pkg, opts) {
		if (!pkg.content) throw new Error("Can not normalize without content");
		await asyncSteps(pkg, opts);
		syncSteps(pkg, opts);
	}
	function syncNormalize(pkg, opts) {
		syncSteps(pkg, opts);
	}
	module.exports = {
		normalize,
		syncNormalize
	};
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/read-package.js
var require_read_package = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { readFile } = require("fs/promises");
	const parseJSON = require_lib$12();
	async function read(filename) {
		try {
			return await readFile(filename, "utf8");
		} catch (err) {
			err.message = `Could not read package.json: ${err}`;
			throw err;
		}
	}
	function parse(data) {
		try {
			return parseJSON(data);
		} catch (err) {
			err.message = `Invalid package.json: ${err}`;
			throw err;
		}
	}
	async function readPackage(filename) {
		return parse(await read(filename));
	}
	module.exports = {
		read,
		parse,
		readPackage
	};
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/sort.js
var require_sort = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	/**
	* arbitrary sort order for package.json largely pulled from:
	* https://github.com/keithamus/sort-package-json/blob/main/defaultRules.md
	*
	* cross checked with:
	* https://github.com/npm/types/blob/main/types/index.d.ts#L104
	* https://docs.npmjs.com/cli/configuring-npm/package-json
	*/
	function packageSort(json) {
		const { name, version, private: isPrivate, description, keywords, homepage, bugs, repository, funding, license, author, maintainers, contributors, type, imports, exports, main, browser, types, bin, man, directories, files, workspaces, scripts, config, dependencies, devDependencies, peerDependencies, peerDependenciesMeta, optionalDependencies, bundledDependencies, bundleDependencies, engines, os, cpu, publishConfig, devEngines, licenses, overrides, ...rest } = json;
		return {
			...typeof name !== "undefined" ? { name } : {},
			...typeof version !== "undefined" ? { version } : {},
			...typeof isPrivate !== "undefined" ? { private: isPrivate } : {},
			...typeof description !== "undefined" ? { description } : {},
			...typeof keywords !== "undefined" ? { keywords } : {},
			...typeof homepage !== "undefined" ? { homepage } : {},
			...typeof bugs !== "undefined" ? { bugs } : {},
			...typeof repository !== "undefined" ? { repository } : {},
			...typeof funding !== "undefined" ? { funding } : {},
			...typeof license !== "undefined" ? { license } : {},
			...typeof author !== "undefined" ? { author } : {},
			...typeof maintainers !== "undefined" ? { maintainers } : {},
			...typeof contributors !== "undefined" ? { contributors } : {},
			...typeof type !== "undefined" ? { type } : {},
			...typeof imports !== "undefined" ? { imports } : {},
			...typeof exports !== "undefined" ? { exports } : {},
			...typeof main !== "undefined" ? { main } : {},
			...typeof browser !== "undefined" ? { browser } : {},
			...typeof types !== "undefined" ? { types } : {},
			...typeof bin !== "undefined" ? { bin } : {},
			...typeof man !== "undefined" ? { man } : {},
			...typeof directories !== "undefined" ? { directories } : {},
			...typeof files !== "undefined" ? { files } : {},
			...typeof workspaces !== "undefined" ? { workspaces } : {},
			...typeof scripts !== "undefined" ? { scripts } : {},
			...typeof config !== "undefined" ? { config } : {},
			...typeof dependencies !== "undefined" ? { dependencies } : {},
			...typeof devDependencies !== "undefined" ? { devDependencies } : {},
			...typeof peerDependencies !== "undefined" ? { peerDependencies } : {},
			...typeof peerDependenciesMeta !== "undefined" ? { peerDependenciesMeta } : {},
			...typeof optionalDependencies !== "undefined" ? { optionalDependencies } : {},
			...typeof bundledDependencies !== "undefined" ? { bundledDependencies } : {},
			...typeof bundleDependencies !== "undefined" ? { bundleDependencies } : {},
			...typeof engines !== "undefined" ? { engines } : {},
			...typeof os !== "undefined" ? { os } : {},
			...typeof cpu !== "undefined" ? { cpu } : {},
			...typeof publishConfig !== "undefined" ? { publishConfig } : {},
			...typeof devEngines !== "undefined" ? { devEngines } : {},
			...typeof licenses !== "undefined" ? { licenses } : {},
			...typeof overrides !== "undefined" ? { overrides } : {},
			...rest
		};
	}
	module.exports = { packageSort };
}));
// ../../node_modules/.pnpm/@npmcli+package-json@7.0.5/node_modules/@npmcli/package-json/lib/index.js
var require_lib$3 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { readFile, writeFile } = require("node:fs/promises");
	const { resolve } = require("node:path");
	const parseJSON = require_lib$12();
	const updateDeps = require_update_dependencies();
	const updateScripts = require_update_scripts();
	const updateWorkspaces = require_update_workspaces();
	const { normalize, syncNormalize } = require_normalize();
	const { read, parse } = require_read_package();
	const { packageSort } = require_sort();
	const knownSteps = /* @__PURE__ */ new Set([
		updateDeps,
		updateScripts,
		updateWorkspaces
	]);
	const knownKeys = /* @__PURE__ */ new Set([
		...updateDeps.knownKeys,
		"scripts",
		"workspaces"
	]);
	module.exports = class PackageJson {
		static fixSteps = Object.freeze([
			"binRefs",
			"bundleDependencies",
			"fixName",
			"fixVersionField",
			"fixRepositoryField",
			"fixDependencies",
			"devDependencies",
			"scriptpath"
		]);
		static normalizeSteps = Object.freeze([
			"_id",
			"_attributes",
			"bundledDependencies",
			"bundleDependencies",
			"optionalDedupe",
			"scripts",
			"funding",
			"bin",
			"binDir"
		]);
		static prepareSteps = Object.freeze([
			"_id",
			"_attributes",
			"bundledDependencies",
			"bundleDependencies",
			"bundleDependenciesDeleteFalse",
			"gypfile",
			"serverjs",
			"scriptpath",
			"authors",
			"readme",
			"mans",
			"binDir",
			"gitHead",
			"fillTypes",
			"normalizeData",
			"binRefs"
		]);
		static async create(path, opts = {}) {
			const p = new PackageJson();
			await p.create(path);
			if (opts.data) return p.update(opts.data);
			return p;
		}
		static async load(path, opts = {}) {
			const p = new PackageJson();
			if (!opts.create) return p.load(path);
			try {
				return await p.load(path);
			} catch (err) {
				if (!err.message.startsWith("Could not read package.json")) throw err;
				return await p.create(path);
			}
		}
		static async fix(path, opts) {
			const p = new PackageJson();
			await p.load(path, true);
			return p.fix(opts);
		}
		static async prepare(path, opts) {
			const p = new PackageJson();
			await p.load(path, true);
			return p.prepare(opts);
		}
		static async normalize(path, opts) {
			const p = new PackageJson();
			await p.load(path);
			return p.normalize(opts);
		}
		#path;
		#manifest;
		#readFileContent = "";
		#canSave = true;
		async load(path, parseIndex) {
			this.#path = path;
			let parseErr;
			try {
				this.#readFileContent = await read(this.filename);
			} catch (err) {
				if (!parseIndex) throw err;
				parseErr = err;
			}
			if (parseErr) {
				const indexFile = resolve(this.path, "index.js");
				let indexFileContent;
				try {
					indexFileContent = await readFile(indexFile, "utf8");
				} catch (err) {
					throw parseErr;
				}
				try {
					this.fromComment(indexFileContent);
				} catch (err) {
					throw parseErr;
				}
				this.#canSave = false;
				return this;
			}
			return this.fromJSON(this.#readFileContent);
		}
		fromJSON(data) {
			this.#manifest = parse(data);
			return this;
		}
		fromContent(data) {
			if (!data || typeof data !== "object") throw new Error("Content data must be an object");
			this.#manifest = data;
			this.#canSave = false;
			return this;
		}
		fromComment(data) {
			data = data.split(/^\/\*\*package(?:\s|$)/m);
			if (data.length < 2) throw new Error("File has no package in comments");
			data = data[1];
			data = data.split(/\*\*\/$/m);
			if (data.length < 2) throw new Error("File has no package in comments");
			data = data[0];
			data = data.replace(/^\s*\*/gm, "");
			this.#manifest = parseJSON(data);
			return this;
		}
		get content() {
			return this.#manifest;
		}
		get path() {
			return this.#path;
		}
		get filename() {
			if (this.path) return resolve(this.path, "package.json");
		}
		create(path) {
			this.#path = path;
			this.#manifest = {};
			return this;
		}
		update(content) {
			if (!this.content) throw new Error("Can not update without content.  Please `load` or `create`");
			for (const step of knownSteps) this.#manifest = step({
				content,
				originalContent: this.content
			});
			for (const [key, value] of Object.entries(content)) if (!knownKeys.has(key)) this.content[key] = value;
			return this;
		}
		async save({ sort } = {}) {
			if (!this.#canSave) throw new Error("No package.json to save to");
			const { [Symbol.for("indent")]: indent, [Symbol.for("newline")]: newline, ...rest } = this.content;
			const format = indent === void 0 ? "  " : indent;
			const eol = newline === void 0 ? "\n" : newline;
			const content = sort ? packageSort(rest) : rest;
			const fileContent = `${JSON.stringify(content, null, format)}\n`.replace(/\n/g, eol);
			if (fileContent.trim() !== this.#readFileContent.trim()) {
				const written = await writeFile(this.filename, fileContent);
				this.#readFileContent = fileContent;
				return written;
			}
		}
		syncNormalize(opts = {}) {
			opts.steps = this.constructor.normalizeSteps.filter((s) => s !== "_attributes");
			syncNormalize(this, opts);
			return this;
		}
		async normalize(opts = {}) {
			if (!opts.steps) opts.steps = this.constructor.normalizeSteps;
			await normalize(this, opts);
			return this;
		}
		async prepare(opts = {}) {
			if (!opts.steps) opts.steps = this.constructor.prepareSteps;
			await normalize(this, opts);
			return this;
		}
		async fix(opts = {}) {
			opts.steps = this.constructor.fixSteps;
			await normalize(this, opts);
			return this;
		}
	};
}));
// ../../node_modules/.pnpm/@npmcli+name-from-folder@4.0.0/node_modules/@npmcli/name-from-folder/lib/index.js
var require_lib$2 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { basename, dirname } = require("path");
	const getName = (parent, base) => parent.charAt(0) === "@" ? `${parent}/${base}` : base;
	module.exports = (dir) => dir ? getName(basename(dirname(dir)), basename(dir)) : false;
}));
// ../../node_modules/.pnpm/@npmcli+map-workspaces@5.0.3/node_modules/@npmcli/map-workspaces/lib/index.js
var require_lib$1 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const path = require("path");
	const getName = require_lib$2();
	const { minimatch } = require_commonjs$2.require_commonjs();
	const pkgJson = require_lib$3();
	const { glob } = require_commonjs$2.require_index_min();
	function appendNegatedPatterns(allPatterns) {
		const patterns = [];
		const negatedPatterns = [];
		for (let pattern of allPatterns) {
			const excl = pattern.match(/^!+/);
			if (excl) pattern = pattern.slice(excl[0].length);
			pattern = pattern.replace(/^\.?\/+/, "");
			if (excl && excl[0].length % 2 === 1) negatedPatterns.push(pattern);
			else {
				for (let i = 0; i < negatedPatterns.length; ++i) {
					const negatedPattern = negatedPatterns[i];
					if (minimatch(pattern, negatedPattern)) negatedPatterns.splice(i, 1);
				}
				patterns.push(pattern);
			}
		}
		for (const negated of negatedPatterns) for (const pattern of minimatch.match(patterns, negated)) patterns.splice(patterns.indexOf(pattern), 1);
		return {
			patterns,
			negatedPatterns
		};
	}
	function getPatterns(workspaces) {
		const workspacesDeclaration = Array.isArray(workspaces.packages) ? workspaces.packages : workspaces;
		if (!Array.isArray(workspacesDeclaration)) throw getError({
			message: "workspaces config expects an Array",
			code: "EWORKSPACESCONFIG"
		});
		return appendNegatedPatterns(workspacesDeclaration);
	}
	function getPackageName(pkg, pathname) {
		return pkg.name || getName(pathname);
	}
	function getGlobPattern(pattern) {
		pattern = pattern.replace(/\\/g, "/");
		return pattern.endsWith("/") ? pattern : `${pattern}/`;
	}
	function getError({ Type = TypeError, message, code }) {
		return Object.assign(new Type(message), { code });
	}
	function reverseResultMap(map) {
		return new Map(Array.from(map, (item) => item.reverse()));
	}
	async function mapWorkspaces(opts = {}) {
		if (!opts || !opts.pkg) throw getError({
			message: "mapWorkspaces missing pkg info",
			code: "EMAPWORKSPACESPKG"
		});
		if (!opts.cwd) opts.cwd = process.cwd();
		const { workspaces = [] } = opts.pkg;
		const { patterns, negatedPatterns } = getPatterns(workspaces);
		const results = /* @__PURE__ */ new Map();
		if (!patterns.length && !negatedPatterns.length) return results;
		const seen = /* @__PURE__ */ new Map();
		const getGlobOpts = () => ({
			...opts,
			ignore: [
				...opts.ignore || [],
				"**/node_modules/**",
				...negatedPatterns
			]
		});
		let matches = await glob(patterns.map((p) => getGlobPattern(p)), getGlobOpts());
		matches = matches.sort((a, b) => a.localeCompare(b, "en"));
		const orderedMatches = [];
		for (const pattern of patterns) orderedMatches.push(...matches.filter((m) => {
			return minimatch(m, pattern, {
				partial: true,
				windowsPathsNoEscape: true
			});
		}));
		for (const match of orderedMatches) {
			let pkg;
			try {
				pkg = await pkgJson.normalize(path.join(opts.cwd, match));
			} catch (err) {
				if (err.code === "ENOENT" || err.code === "ENOTDIR") continue;
				else throw err;
			}
			const name = getPackageName(pkg.content, pkg.path);
			let seenPackagePathnames = seen.get(name);
			if (!seenPackagePathnames) {
				seenPackagePathnames = /* @__PURE__ */ new Set();
				seen.set(name, seenPackagePathnames);
			}
			seenPackagePathnames.add(pkg.path);
		}
		const errorMessageArray = ["must not have multiple workspaces with the same name"];
		for (const [packageName, seenPackagePathnames] of seen) if (seenPackagePathnames.size > 1) addDuplicateErrorMessages(errorMessageArray, packageName, seenPackagePathnames);
		else results.set(packageName, seenPackagePathnames.values().next().value);
		if (errorMessageArray.length > 1) throw getError({
			Type: Error,
			message: errorMessageArray.join("\n"),
			code: "EDUPLICATEWORKSPACE"
		});
		return results;
	}
	function addDuplicateErrorMessages(messageArray, packageName, packagePathnames) {
		messageArray.push(`package '${packageName}' has conflicts in the following paths:`);
		for (const packagePathname of packagePathnames) messageArray.push("    " + packagePathname);
	}
	mapWorkspaces.virtual = function(opts = {}) {
		if (!opts || !opts.lockfile) throw getError({
			message: "mapWorkspaces.virtual missing lockfile info",
			code: "EMAPWORKSPACESLOCKFILE"
		});
		if (!opts.cwd) opts.cwd = process.cwd();
		const { packages = {} } = opts.lockfile;
		const { workspaces = [] } = packages[""] || {};
		const results = /* @__PURE__ */ new Map();
		const { patterns, negatedPatterns } = getPatterns(workspaces);
		if (!patterns.length && !negatedPatterns.length) return results;
		negatedPatterns.push("**/node_modules/**");
		const packageKeys = Object.keys(packages);
		for (const pattern of negatedPatterns) for (const packageKey of minimatch.match(packageKeys, pattern)) packageKeys.splice(packageKeys.indexOf(packageKey), 1);
		for (const pattern of patterns) for (const packageKey of minimatch.match(packageKeys, pattern)) {
			const packagePathname = path.join(opts.cwd, packageKey);
			const name = getPackageName(packages[packageKey], packagePathname);
			results.set(packagePathname, name);
		}
		return reverseResultMap(results);
	};
	module.exports = mapWorkspaces;
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/index.js
var require_lib = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const { walkUp } = require_commonjs();
	const ini = require_ini();
	const nopt = require_nopt();
	const { log, time } = require_commonjs$2.require_lib$1();
	const { resolve, dirname, join } = require("node:path");
	const { homedir } = require("node:os");
	const { readFile, writeFile, chmod, unlink, stat, mkdir } = require("node:fs/promises");
	const internalEnv = [
		"npm-version",
		"global-prefix",
		"local-prefix"
	];
	const fileExists = (...p) => stat(resolve(...p)).then((st) => st.isFile()).catch(() => false);
	const dirExists = (...p) => stat(resolve(...p)).then((st) => st.isDirectory()).catch(() => false);
	const hasOwnProperty = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
	const typeDefs = require_type_defs();
	const nerfDart = require_nerf_dart();
	const envReplace = require_env_replace();
	const parseField = require_parse_field();
	const setEnvs = require_set_envs();
	const confFileTypes = /* @__PURE__ */ new Set([
		"global",
		"user",
		"project"
	]);
	const confTypes = /* @__PURE__ */ new Set([
		"default",
		"builtin",
		...confFileTypes,
		"env",
		"cli"
	]);
	var Config = class {
		#loaded = false;
		#flatten;
		#flatOptions = null;
		#warnings = [];
		static get typeDefs() {
			return typeDefs;
		}
		constructor({ definitions, shorthands, flatten, nerfDarts = [], npmPath, env = process.env, argv = process.argv, platform = process.platform, execPath = process.execPath, cwd = process.cwd(), excludeNpmCwd = false, warn = true }) {
			this.nerfDarts = nerfDarts;
			this.definitions = definitions;
			const { types, defaults, deprecated } = getTypesFromDefinitions(definitions);
			this.deprecated = deprecated;
			this.#flatten = flatten;
			this.types = types;
			this.shorthands = shorthands;
			this.defaults = defaults;
			this.npmPath = npmPath;
			this.npmBin = join(this.npmPath, "bin/npm-cli.js");
			this.argv = argv;
			this.env = env;
			this.execPath = execPath;
			this.platform = platform;
			this.cwd = cwd;
			this.excludeNpmCwd = excludeNpmCwd;
			this.globalPrefix = null;
			this.localPrefix = null;
			this.localPackage = null;
			this.home = null;
			const wheres = [...confTypes];
			this.data = /* @__PURE__ */ new Map();
			let parent = null;
			for (const where of wheres) this.data.set(where, parent = new ConfigData(parent));
			this.data.set = () => {
				throw new Error("cannot change internal config data structure");
			};
			this.data.delete = () => {
				throw new Error("cannot change internal config data structure");
			};
			this.sources = /* @__PURE__ */ new Map([]);
			for (const { data } of this.data.values()) this.list.unshift(data);
			this.#loaded = false;
			this.warn = warn;
		}
		get list() {
			const list = [];
			for (const { data } of this.data.values()) list.unshift(data);
			return list;
		}
		get loaded() {
			return this.#loaded;
		}
		get prefix() {
			return this.#get("global") ? this.globalPrefix : this.localPrefix;
		}
		find(key) {
			if (!this.loaded) throw new Error("call config.load() before reading values");
			const entries = [...this.data.entries()];
			for (let i = entries.length - 1; i > -1; i--) {
				const [where, { data }] = entries[i];
				if (hasOwnProperty(data, key)) return where;
			}
			return null;
		}
		get(key, where) {
			if (!this.loaded) throw new Error("call config.load() before reading values");
			return this.#get(key, where);
		}
		#get(key, where = null) {
			if (where !== null && !confTypes.has(where)) throw new Error("invalid config location param: " + where);
			const { data } = this.data.get(where || "cli");
			return where === null || hasOwnProperty(data, key) ? data[key] : void 0;
		}
		set(key, val, where = "cli") {
			if (!this.loaded) throw new Error("call config.load() before setting values");
			if (!confTypes.has(where)) throw new Error("invalid config location param: " + where);
			this.#checkDeprecated(key);
			const { data, raw } = this.data.get(where);
			data[key] = val;
			if ([
				"global",
				"user",
				"project"
			].includes(where)) raw[key] = val;
			this.data.get(where)[_valid] = null;
			this.#flatOptions = null;
		}
		get flat() {
			if (this.#flatOptions) return this.#flatOptions;
			const timeEnd = time.start("config:load:flatten");
			this.#flatOptions = {};
			for (const { data } of this.data.values()) this.#flatten(data, this.#flatOptions);
			this.#flatOptions.nodeBin = this.execPath;
			this.#flatOptions.npmBin = this.npmBin;
			timeEnd();
			return this.#flatOptions;
		}
		delete(key, where = "cli") {
			if (!this.loaded) throw new Error("call config.load() before deleting values");
			if (!confTypes.has(where)) throw new Error("invalid config location param: " + where);
			const { data, raw } = this.data.get(where);
			delete data[key];
			if ([
				"global",
				"user",
				"project"
			].includes(where)) delete raw[key];
			this.data.get(where)[_valid] = null;
			this.#flatOptions = null;
		}
		async load() {
			if (this.loaded) throw new Error("attempting to load npm config multiple times");
			this.loadDefaults();
			await this.loadBuiltinConfig();
			this.loadCLI();
			this.loadEnv();
			await this.loadProjectConfig();
			await this.loadUserConfig();
			await this.loadGlobalConfig();
			this.#loaded = true;
			this.globalPrefix = this.get("prefix");
			this.setEnvs();
		}
		loadDefaults() {
			this.loadGlobalPrefix();
			this.loadHome();
			const defaultsObject = {
				...this.defaults,
				prefix: this.globalPrefix
			};
			try {
				defaultsObject["npm-version"] = require(join(this.npmPath, "package.json")).version;
			} catch {}
			this.#loadObject(defaultsObject, "default", "default values");
			const { data } = this.data.get("default");
			Object.defineProperty(data, "globalconfig", {
				get: () => resolve(this.#get("prefix"), "etc/npmrc"),
				set(value) {
					Object.defineProperty(data, "globalconfig", {
						value,
						configurable: true,
						writable: true,
						enumerable: true
					});
				},
				configurable: true,
				enumerable: true
			});
		}
		loadHome() {
			this.home = this.env.HOME || homedir();
		}
		loadGlobalPrefix() {
			if (this.globalPrefix) throw new Error("cannot load default global prefix more than once");
			if (this.env.PREFIX) this.globalPrefix = this.env.PREFIX;
			else if (this.platform === "win32") this.globalPrefix = dirname(this.execPath);
			else {
				this.globalPrefix = dirname(dirname(this.execPath));
				if (this.env.DESTDIR) this.globalPrefix = join(this.env.DESTDIR, this.globalPrefix);
			}
		}
		loadEnv() {
			const conf = Object.create(null);
			for (const [envKey, envVal] of Object.entries(this.env)) {
				if (!/^npm_config_/i.test(envKey) || envVal === "") continue;
				let key = envKey.slice(11);
				if (!key.startsWith("//")) key = key.replace(/(?!^)_/g, "-").toLowerCase();
				conf[key] = envVal;
			}
			this.#loadObject(conf, "env", "environment");
		}
		loadCLI() {
			for (const s of Object.keys(this.shorthands)) if (s.length > 1 && this.argv.includes(`-${s}`)) log.warn(`-${s} is not a valid single-hyphen cli flag and will be removed in the future`);
			nopt.invalidHandler = (k, val, type) => this.invalidHandler(k, val, type, "command line options", "cli");
			nopt.unknownHandler = (k, next) => this.unknownHandler(k, next);
			nopt.abbrevHandler = this.abbrevHandler;
			const conf = nopt(this.types, this.shorthands, this.argv);
			nopt.invalidHandler = null;
			nopt.unknownHandler = null;
			this.parsedArgv = conf.argv;
			delete conf.argv;
			this.#loadObject(conf, "cli", "command line options");
		}
		get valid() {
			for (const [where, { valid }] of this.data.entries()) if (valid === false || valid === null && !this.validate(where)) return false;
			return true;
		}
		validate(where) {
			if (!where) {
				let valid = true;
				const authProblems = [];
				for (const entryWhere of this.data.keys()) {
					if (entryWhere === "default" || entryWhere === "builtin" || entryWhere === "cli") continue;
					const ret = this.validate(entryWhere);
					valid = valid && ret;
					if ([
						"global",
						"user",
						"project"
					].includes(entryWhere)) {
						for (const key of ["_authtoken", "-authtoken"]) if (this.get(key, entryWhere)) authProblems.push({
							action: "delete",
							key,
							where: entryWhere
						});
						const nerfedReg = nerfDart(this.get("registry"));
						for (const key of [
							"_auth",
							"_authToken",
							"username",
							"_password"
						]) if (this.get(key, entryWhere)) {
							if (key === "username" && !this.get("_password", entryWhere)) authProblems.push({
								action: "delete",
								key,
								where: entryWhere
							});
							else if (key === "_password" && !this.get("username", entryWhere)) authProblems.push({
								action: "delete",
								key,
								where: entryWhere
							});
							else authProblems.push({
								action: "rename",
								from: key,
								to: `${nerfedReg}:${key}`,
								where: entryWhere
							});
						}
					}
				}
				if (authProblems.length) {
					const { ErrInvalidAuth } = require_errors$1();
					throw new ErrInvalidAuth(authProblems);
				}
				return valid;
			} else {
				const obj = this.data.get(where);
				obj[_valid] = true;
				nopt.invalidHandler = (k, val, type) => this.invalidHandler(k, val, type, obj.source, where);
				nopt.clean(obj.data, this.types, typeDefs);
				nopt.invalidHandler = null;
				return obj[_valid];
			}
		}
		repair(problems) {
			if (!problems) try {
				this.validate();
			} catch (err) {
				// istanbul ignore next
				if (err.code !== "ERR_INVALID_AUTH") throw err;
				problems = err.problems;
			} finally {
				if (!problems) problems = [];
			}
			for (const problem of problems)
 // istanbul ignore else
			if (problem.action === "delete") this.delete(problem.key, problem.where);
			else if (problem.action === "rename") {
				const raw = this.data.get(problem.where).raw?.[problem.from];
				const calculated = this.get(problem.from, problem.where);
				this.set(problem.to, raw || calculated, problem.where);
				this.delete(problem.from, problem.where);
			}
		}
		isDefault(key) {
			const [defaultType, ...types] = [...confTypes];
			const defaultData = this.data.get(defaultType).data;
			return hasOwnProperty(defaultData, key) && types.every((type) => {
				const typeData = this.data.get(type).data;
				return !hasOwnProperty(typeData, key);
			});
		}
		invalidHandler(k, val, type, source, where) {
			const typeDescription = require_type_description();
			log.warn("invalid config", k + "=" + JSON.stringify(val), `set in ${source}`);
			this.data.get(where)[_valid] = false;
			if (Array.isArray(type)) {
				if (type.includes(typeDefs.url.type)) type = typeDefs.url.type;
				else 
				/* istanbul ignore if - no actual configs matching this, but
				* path types SHOULD be handled this way, like URLs, for the
				* same reason */
				if (type.includes(typeDefs.path.type)) type = typeDefs.path.type;
			}
			const typeDesc = typeDescription(type);
			const mustBe = typeDesc.filter((m) => m !== void 0 && m !== Array);
			const msg = "Must be" + this.#getOneOfKeywords(mustBe, typeDesc);
			const desc = mustBe.length === 1 ? mustBe[0] : [...new Set(mustBe.map((n) => typeof n === "string" ? n : JSON.stringify(n)))].join(", ");
			log.warn("invalid config", msg, desc);
		}
		abbrevHandler(short, long) {
			log.warn(`Expanding --${short} to --${long}. This will stop working in the next major version of npm.`);
		}
		unknownHandler(key, next) {
			if (next) this.queueWarning(`unknown:${next}`, `"${next}" is being parsed as a normal command line argument.`);
		}
		#getOneOfKeywords(mustBe, typeDesc) {
			let keyword;
			if (mustBe.length === 1 && typeDesc.includes(Array)) keyword = " one or more";
			else if (mustBe.length > 1 && typeDesc.includes(Array)) keyword = " one or more of:";
			else if (mustBe.length > 1) keyword = " one of:";
			else keyword = "";
			return keyword;
		}
		#loadObject(obj, where, source, er = null) {
			const conf = this.data.get(where);
			if (conf.source) {
				const m = `double-loading "${where}" configs from ${source}, previously loaded from ${conf.source}`;
				throw new Error(m);
			}
			if (this.sources.has(source)) {
				const m = `double-loading config "${source}" as "${where}", previously loaded as "${this.sources.get(source)}"`;
				throw new Error(m);
			}
			conf.source = source;
			this.sources.set(source, where);
			if (er) {
				conf.loadError = er;
				if (er.code !== "ENOENT") log.verbose("config", `error loading ${where} config`, er);
			} else {
				conf.raw = obj;
				outer: for (const [key, value] of Object.entries(obj)) {
					const k = envReplace(key, this.env);
					const v = this.parseField(value, k);
					if (where !== "default") {
						this.#checkDeprecated(k);
						if (this.definitions[key]?.exclusive) {
							for (const exclusive of this.definitions[key].exclusive) if (!this.isDefault(exclusive)) {
								if (where === "env") {
									const cliData = this.data.get("cli").data;
									if (Object.hasOwn(cliData, exclusive)) continue outer;
								}
								throw new TypeError(`--${key} cannot be provided when using --${exclusive}`);
							}
						}
					}
					if (where !== "default" || key === "npm-version") this.checkUnknown(where, key);
					conf.data[k] = v;
				}
			}
		}
		checkUnknown(where, key) {
			if (!this.definitions[key]) {
				if (internalEnv.includes(key)) return;
				const hint = where !== "cli" ? " See `npm help npmrc` for supported config options." : "";
				if (!key.includes(":")) {
					this.queueWarning(key, `Unknown ${where} config "${where === "cli" ? "--" : ""}${key}". This will stop working in the next major version of npm.${hint}`);
					return;
				}
				const baseKey = key.split(":").pop();
				if (!this.definitions[baseKey] && !this.nerfDarts.includes(baseKey)) this.queueWarning(baseKey, `Unknown ${where} config "${baseKey}" (${key}). This will stop working in the next major version of npm.${hint}`);
			}
		}
		#checkDeprecated(key) {
			if (this.deprecated[key]) log.warn("config", key, this.deprecated[key]);
		}
		parseField(f, key, listElement = false) {
			return parseField(f, key, this, listElement);
		}
		async #loadFile(file, type) {
			log.silly("config", `load:file:${file}`);
			await readFile(file, "utf8").then((data) => {
				const parsedConfig = ini.parse(data);
				if (type === "project" && parsedConfig.prefix) log.error("config", `prefix cannot be changed from project config: ${file}.`);
				return this.#loadObject(parsedConfig, type, file);
			}, (er) => this.#loadObject(null, type, file, er));
		}
		loadBuiltinConfig() {
			return this.#loadFile(resolve(this.npmPath, "npmrc"), "builtin");
		}
		async loadProjectConfig() {
			await this.loadLocalPrefix();
			if (this.localPackage == null) this.localPackage = await fileExists(this.localPrefix, "package.json");
			if (this.#get("global") === true || this.#get("location") === "global") {
				this.data.get("project").source = "(global mode enabled, ignored)";
				this.sources.set(this.data.get("project").source, "project");
				return;
			}
			const projectFile = resolve(this.localPrefix, ".npmrc");
			if (projectFile !== this.#get("userconfig")) return this.#loadFile(projectFile, "project");
			else {
				this.data.get("project").source = "(same as \"user\" config, ignored)";
				this.sources.set(this.data.get("project").source, "project");
			}
		}
		async loadLocalPrefix() {
			const cliPrefix = this.#get("prefix", "cli");
			if (cliPrefix) {
				this.localPrefix = cliPrefix;
				return;
			}
			const cliWorkspaces = this.#get("workspaces", "cli");
			const isGlobal = this.#get("global") || this.#get("location") === "global";
			for (const p of walkUp(this.cwd)) {
				if (this.excludeNpmCwd && p === this.npmPath) break;
				const hasPackageJson = await fileExists(p, "package.json");
				if (!this.localPrefix && (hasPackageJson || await dirExists(p, "node_modules"))) {
					this.localPrefix = p;
					this.localPackage = hasPackageJson;
					if (cliWorkspaces === false || isGlobal) return;
					continue;
				}
				if (this.localPrefix && hasPackageJson) {
					const { content: pkg } = await require_lib$3().normalize(p).catch(() => ({ content: {} }));
					if (!pkg?.workspaces) continue;
					const workspaces = await require_lib$1()({
						cwd: p,
						pkg
					});
					for (const w of workspaces.values()) if (w === this.localPrefix) {
						if (await fileExists(this.localPrefix, ".npmrc")) log.warn("config", `ignoring workspace config at ${this.localPrefix}/.npmrc`);
						const { data } = this.data.get("default");
						data.workspace = [this.localPrefix];
						this.localPrefix = p;
						this.localPackage = hasPackageJson;
						log.info("config", `found workspace root at ${this.localPrefix}`);
						return;
					}
				}
			}
			if (!this.localPrefix) this.localPrefix = this.cwd;
		}
		loadUserConfig() {
			return this.#loadFile(this.#get("userconfig"), "user");
		}
		loadGlobalConfig() {
			return this.#loadFile(this.#get("globalconfig"), "global");
		}
		async save(where) {
			if (!this.loaded) throw new Error("call config.load() before saving");
			if (!confFileTypes.has(where)) throw new Error("invalid config location param: " + where);
			const conf = this.data.get(where);
			conf[_loadError] = null;
			if (where === "user") {
				const nerfed = nerfDart(this.get("registry"));
				const email = this.get(`${nerfed}:email`, "user");
				if (email) {
					this.delete(`${nerfed}:email`, "user");
					this.set("email", email, "user");
				}
			}
			const iniData = ini.stringify(conf.raw).trim() + "\n";
			if (!iniData.trim()) {
				await unlink(conf.source).catch(() => {});
				return;
			}
			const dir = dirname(conf.source);
			await mkdir(dir, { recursive: true });
			await writeFile(conf.source, iniData, "utf8");
			const mode = where === "user" ? 384 : 438;
			await chmod(conf.source, mode);
		}
		clearCredentialsByURI(uri, level = "user") {
			const nerfed = nerfDart(uri);
			if (nerfDart(this.get("registry")) === nerfed) {
				this.delete(`-authtoken`, level);
				this.delete(`_authToken`, level);
				this.delete(`_authtoken`, level);
				this.delete(`_auth`, level);
				this.delete(`_password`, level);
				this.delete(`username`, level);
				const email = this.get(`${nerfed}:email`, level);
				if (email) this.set("email", email, level);
			}
			this.delete(`${nerfed}:_authToken`, level);
			this.delete(`${nerfed}:_auth`, level);
			this.delete(`${nerfed}:_password`, level);
			this.delete(`${nerfed}:username`, level);
			this.delete(`${nerfed}:email`, level);
			this.delete(`${nerfed}:certfile`, level);
			this.delete(`${nerfed}:keyfile`, level);
		}
		setCredentialsByURI(uri, { token, username, password, certfile, keyfile }) {
			const nerfed = nerfDart(uri);
			this.delete(`${nerfed}:always-auth`, "user");
			this.delete(`${nerfed}:email`, "user");
			if (certfile && keyfile) {
				this.set(`${nerfed}:certfile`, certfile, "user");
				this.set(`${nerfed}:keyfile`, keyfile, "user");
			}
			if (token) {
				this.set(`${nerfed}:_authToken`, token, "user");
				this.delete(`${nerfed}:_password`, "user");
				this.delete(`${nerfed}:username`, "user");
			} else if (username || password) {
				if (!username) throw new Error("must include username");
				if (!password) throw new Error("must include password");
				this.delete(`${nerfed}:_authToken`, "user");
				this.set(`${nerfed}:username`, username, "user");
				const encoded = Buffer.from(password, "utf8").toString("base64");
				this.set(`${nerfed}:_password`, encoded, "user");
			} else if (!certfile || !keyfile) throw new Error("No credentials to set.");
		}
		getCredentialsByURI(uri) {
			const nerfed = nerfDart(uri);
			const def = nerfDart(this.get("registry"));
			const creds = {};
			const email = this.get(`${nerfed}:email`) || this.get("email");
			if (email) {
				if (nerfed === def) this.set("email", email, "user");
				creds.email = email;
			}
			const certfileReg = this.get(`${nerfed}:certfile`);
			const keyfileReg = this.get(`${nerfed}:keyfile`);
			if (certfileReg && keyfileReg) {
				creds.certfile = certfileReg;
				creds.keyfile = keyfileReg;
			}
			const tokenReg = this.get(`${nerfed}:_authToken`);
			if (tokenReg) {
				creds.token = tokenReg;
				return creds;
			}
			const userReg = this.get(`${nerfed}:username`);
			const passReg = this.get(`${nerfed}:_password`);
			if (userReg && passReg) {
				creds.username = userReg;
				creds.password = Buffer.from(passReg, "base64").toString("utf8");
				const auth = `${creds.username}:${creds.password}`;
				creds.auth = Buffer.from(auth, "utf8").toString("base64");
				return creds;
			}
			const authReg = this.get(`${nerfed}:_auth`);
			if (authReg) {
				const authSplit = Buffer.from(authReg, "base64").toString("utf8").split(":");
				creds.username = authSplit.shift();
				creds.password = authSplit.join(":");
				creds.auth = authReg;
				return creds;
			}
			return creds;
		}
		setEnvs() {
			setEnvs(this);
		}
		removeWarning(key) {
			this.#warnings = this.#warnings.filter((w) => w.type !== key);
		}
		getUnknownPositionals() {
			return this.#warnings.filter((w) => w.type.startsWith("unknown:")).map((w) => w.type.slice(8));
		}
		removeUnknownPositional(value) {
			this.removeWarning(`unknown:${value}`);
		}
		queueWarning(type, ...args) {
			if (!this.warn) this.#warnings.push({
				type,
				args
			});
			else log.warn(...args);
		}
		logWarnings() {
			for (const warning of this.#warnings) log.warn(...warning.args);
			this.#warnings = [];
		}
	};
	const _loadError = Symbol("loadError");
	const _valid = Symbol("valid");
	var ConfigData = class {
		#data;
		#source = null;
		#raw = null;
		constructor(parent) {
			this.#data = Object.create(parent && parent.data);
			this.#raw = {};
			this[_valid] = true;
		}
		get data() {
			return this.#data;
		}
		get valid() {
			return this[_valid];
		}
		set source(s) {
			if (this.#source) throw new Error("cannot set ConfigData source more than once");
			this.#source = s;
		}
		get source() {
			return this.#source;
		}
		set loadError(e) {
			if (this[_loadError] || Object.keys(this.#raw).length) throw new Error("cannot set ConfigData loadError after load");
			this[_loadError] = e;
		}
		get loadError() {
			return this[_loadError];
		}
		set raw(r) {
			if (Object.keys(this.#raw).length || this[_loadError]) throw new Error("cannot set ConfigData raw after load");
			this.#raw = r;
		}
		get raw() {
			return this.#raw;
		}
	};
	const getTypesFromDefinitions = (definitions) => {
		const types = {};
		const defaults = {};
		const deprecated = {};
		for (const [key, def] of Object.entries(definitions)) {
			defaults[key] = def.default;
			types[key] = def.type;
			if (def.deprecated) deprecated[key] = def.deprecated.trim().replace(/\n +/, "\n");
		}
		return {
			types,
			defaults,
			deprecated
		};
	};
	module.exports = Config;
	module.exports.getTypesFromDefinitions = getTypesFromDefinitions;
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/definitions/definition.js
var require_definition = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const required = [
		"type",
		"description",
		"default",
		"key"
	];
	const allowed = [
		"default",
		"defaultDescription",
		"deprecated",
		"description",
		"exclusive",
		"flatten",
		"hint",
		"key",
		"short",
		"type",
		"typeDescription",
		"usage",
		"envExport",
		"alias",
		"required"
	];
	const { semver: { type: semver }, Umask: { type: Umask }, url: { type: url }, path: { type: path } } = require_type_defs();
	var Definition = class {
		constructor(key, def) {
			this.key = key;
			this.envExport = true;
			Object.assign(this, def);
			this.validate();
			if (!this.defaultDescription) this.defaultDescription = describeValue(this.default);
			if (!this.typeDescription) this.typeDescription = describeType(this.type);
			if (!this.hint) {
				if (this.type === Number) this.hint = "<number>";
				else this.hint = `<${this.key}>`;
			}
			if (!this.usage) this.usage = describeUsage(this);
		}
		validate() {
			for (const req of required) if (!Object.prototype.hasOwnProperty.call(this, req)) throw new Error(`config lacks ${req}: ${this.key}`);
			if (!this.key) throw new Error(`config lacks key: ${this.key}`);
			for (const field of Object.keys(this)) if (!allowed.includes(field)) throw new Error(`config defines unknown field ${field}: ${this.key}`);
		}
		describe() {
			const description = unindent(this.description);
			const noEnvExport = this.envExport ? "" : `
This value is not exported to the environment for child processes.
`;
			const deprecated = !this.deprecated ? "" : `* DEPRECATED: ${unindent(this.deprecated)}\n`;
			const exclusive = !this.exclusive ? "" : `\nThis config cannot be used with: \`${this.exclusive.join("`, `")}\``;
			return wrapAll(`#### \`${this.key}\`

* Default: ${unindent(this.defaultDescription)}
* Type: ${unindent(this.typeDescription)}
${deprecated}
${description}
${exclusive}
${noEnvExport}`);
		}
	};
	const describeUsage = (def) => {
		let key = "";
		if (!Array.isArray(def.type)) {
			if (def.short) key = `-${def.short}|`;
			if (def.type === Boolean && def.default !== false) key = `${key}--no-${def.key}`;
			else key = `${key}--${def.key}`;
			if (def.type !== Boolean) key = `${key} ${def.hint}`;
			return key;
		}
		key = `--${def.key}`;
		if (def.short) key = `-${def.short}|--${def.key}`;
		let types = def.type;
		const multiple = types.includes(Array);
		const bool = types.includes(Boolean);
		types = types.filter((t) => t !== null && t !== Array && t !== Boolean);
		if (!types.length) return key;
		let description;
		if (!types.some((t) => typeof t !== "string")) description = `<${types.filter((d) => d).join("|")}>`;
		else description = def.hint;
		if (bool) key = `--no-${def.key}|${key}`;
		const usage = `${key} ${description}`;
		if (multiple) return `${usage} [${usage} ...]`;
		else return usage;
	};
	const describeType = (type) => {
		if (Array.isArray(type)) {
			const descriptions = type.filter((t) => t !== Array).map((t) => describeType(t));
			const last = descriptions.length > 1 ? [descriptions.pop()] : [];
			const oxford = descriptions.length > 1 ? ", or " : " or ";
			return `${[descriptions.join(", ")].concat(last).join(oxford)}${type.includes(Array) ? " (can be set multiple times)" : ""}`;
		}
		switch (type) {
			case String: return "String";
			case Number: return "Number";
			case Umask: return "Octal numeric string in range 0000..0777 (0..511)";
			case Boolean: return "Boolean";
			case Date: return "Date";
			case path: return "Path";
			case semver: return "SemVer string";
			case url: return "URL";
			default: return describeValue(type);
		}
	};
	const describeValue = (val) => typeof val === "string" ? JSON.stringify(val) : String(val);
	const unindent = (s) => {
		const match = s.match(/\n +/);
		return !match ? s.trim() : s.split(match[0]).join("\n").trim();
	};
	const wrap = (s) => {
		const cols = Math.min(Math.max(20, process.stdout.columns) || 80, 80) - 5;
		return unindent(s).split(/[ \n]+/).reduce((left, right) => {
			const last = left.split("\n").pop();
			return left + (last.length && last.length + right.length > cols ? "\n" : " ") + right;
		});
	};
	const wrapAll = (s) => {
		let inCodeBlock = false;
		return s.split("\n\n").map((block) => {
			if (inCodeBlock || block.startsWith("```")) {
				inCodeBlock = !block.endsWith("```");
				return block;
			}
			if (block.charAt(0) === "*") return "* " + block.slice(1).trim().split("\n* ").map((li) => {
				return wrap(li).replace(/\n/g, "\n  ");
			}).join("\n* ");
			else return wrap(block);
		}).join("\n\n");
	};
	module.exports = Definition;
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/parse-allow-scripts-list.js
var require_parse_allow_scripts_list = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const parseAllowScriptsList = (raw) => {
		const parts = [];
		const entries = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
		for (const entry of entries) {
			if (typeof entry !== "string") continue;
			for (const part of entry.split(",")) {
				const trimmed = part.trim();
				if (trimmed) parts.push(trimmed);
			}
		}
		return parts;
	};
	module.exports = parseAllowScriptsList;
}));
// ../../node_modules/.pnpm/ci-info@4.5.0/node_modules/ci-info/vendors.json
var require_vendors = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	module.exports = [
		{
			"name": "Agola CI",
			"constant": "AGOLA",
			"env": "AGOLA_GIT_REF",
			"pr": "AGOLA_PULL_REQUEST_ID"
		},
		{
			"name": "Alpic",
			"constant": "ALPIC",
			"env": "ALPIC_HOST"
		},
		{
			"name": "Appcircle",
			"constant": "APPCIRCLE",
			"env": "AC_APPCIRCLE",
			"pr": {
				"env": "AC_GIT_PR",
				"ne": "false"
			}
		},
		{
			"name": "AppVeyor",
			"constant": "APPVEYOR",
			"env": "APPVEYOR",
			"pr": "APPVEYOR_PULL_REQUEST_NUMBER"
		},
		{
			"name": "AWS CodeBuild",
			"constant": "CODEBUILD",
			"env": "CODEBUILD_BUILD_ARN",
			"pr": {
				"env": "CODEBUILD_WEBHOOK_EVENT",
				"any": [
					"PULL_REQUEST_CREATED",
					"PULL_REQUEST_UPDATED",
					"PULL_REQUEST_REOPENED"
				]
			}
		},
		{
			"name": "Azure Pipelines",
			"constant": "AZURE_PIPELINES",
			"env": "TF_BUILD",
			"pr": { "BUILD_REASON": "PullRequest" }
		},
		{
			"name": "Bamboo",
			"constant": "BAMBOO",
			"env": "bamboo_planKey"
		},
		{
			"name": "Bitbucket Pipelines",
			"constant": "BITBUCKET",
			"env": "BITBUCKET_COMMIT",
			"pr": "BITBUCKET_PR_ID"
		},
		{
			"name": "Bitrise",
			"constant": "BITRISE",
			"env": "BITRISE_IO",
			"pr": "BITRISE_PULL_REQUEST"
		},
		{
			"name": "Buddy",
			"constant": "BUDDY",
			"env": "BUDDY_WORKSPACE_ID",
			"pr": "BUDDY_EXECUTION_PULL_REQUEST_ID"
		},
		{
			"name": "Buildkite",
			"constant": "BUILDKITE",
			"env": "BUILDKITE",
			"pr": {
				"env": "BUILDKITE_PULL_REQUEST",
				"ne": "false"
			}
		},
		{
			"name": "Capawesome Cloud",
			"constant": "CAPAWESOME_CLOUD",
			"env": "CAPAWESOME_CLOUD"
		},
		{
			"name": "CircleCI",
			"constant": "CIRCLE",
			"env": "CIRCLECI",
			"pr": "CIRCLE_PULL_REQUEST"
		},
		{
			"name": "Cirrus CI",
			"constant": "CIRRUS",
			"env": "CIRRUS_CI",
			"pr": "CIRRUS_PR"
		},
		{
			"name": "Cloudflare Pages",
			"constant": "CLOUDFLARE_PAGES",
			"env": "CF_PAGES"
		},
		{
			"name": "Cloudflare Workers",
			"constant": "CLOUDFLARE_WORKERS",
			"env": "WORKERS_CI"
		},
		{
			"name": "Codefresh",
			"constant": "CODEFRESH",
			"env": "CF_BUILD_ID",
			"pr": { "any": ["CF_PULL_REQUEST_NUMBER", "CF_PULL_REQUEST_ID"] }
		},
		{
			"name": "Codemagic",
			"constant": "CODEMAGIC",
			"env": "CM_BUILD_ID",
			"pr": "CM_PULL_REQUEST"
		},
		{
			"name": "Codeship",
			"constant": "CODESHIP",
			"env": { "CI_NAME": "codeship" }
		},
		{
			"name": "Drone",
			"constant": "DRONE",
			"env": "DRONE",
			"pr": { "DRONE_BUILD_EVENT": "pull_request" }
		},
		{
			"name": "dsari",
			"constant": "DSARI",
			"env": "DSARI"
		},
		{
			"name": "Earthly",
			"constant": "EARTHLY",
			"env": "EARTHLY_CI"
		},
		{
			"name": "Expo Application Services",
			"constant": "EAS",
			"env": "EAS_BUILD"
		},
		{
			"name": "Gerrit",
			"constant": "GERRIT",
			"env": "GERRIT_PROJECT"
		},
		{
			"name": "Gitea Actions",
			"constant": "GITEA_ACTIONS",
			"env": "GITEA_ACTIONS"
		},
		{
			"name": "GitHub Actions",
			"constant": "GITHUB_ACTIONS",
			"env": "GITHUB_ACTIONS",
			"pr": { "GITHUB_EVENT_NAME": "pull_request" }
		},
		{
			"name": "GitLab CI",
			"constant": "GITLAB",
			"env": "GITLAB_CI",
			"pr": "CI_MERGE_REQUEST_ID"
		},
		{
			"name": "GoCD",
			"constant": "GOCD",
			"env": "GO_PIPELINE_LABEL"
		},
		{
			"name": "Google Cloud Build",
			"constant": "GOOGLE_CLOUD_BUILD",
			"env": "BUILDER_OUTPUT"
		},
		{
			"name": "Harness CI",
			"constant": "HARNESS",
			"env": "HARNESS_BUILD_ID"
		},
		{
			"name": "Heroku",
			"constant": "HEROKU",
			"env": {
				"env": "NODE",
				"includes": "/app/.heroku/node/bin/node"
			}
		},
		{
			"name": "Hudson",
			"constant": "HUDSON",
			"env": "HUDSON_URL"
		},
		{
			"name": "Jenkins",
			"constant": "JENKINS",
			"env": ["JENKINS_URL", "BUILD_ID"],
			"pr": { "any": ["ghprbPullId", "CHANGE_ID"] }
		},
		{
			"name": "LayerCI",
			"constant": "LAYERCI",
			"env": "LAYERCI",
			"pr": "LAYERCI_PULL_REQUEST"
		},
		{
			"name": "Magnum CI",
			"constant": "MAGNUM",
			"env": "MAGNUM"
		},
		{
			"name": "Netlify CI",
			"constant": "NETLIFY",
			"env": "NETLIFY",
			"pr": {
				"env": "PULL_REQUEST",
				"ne": "false"
			}
		},
		{
			"name": "Nevercode",
			"constant": "NEVERCODE",
			"env": "NEVERCODE",
			"pr": {
				"env": "NEVERCODE_PULL_REQUEST",
				"ne": "false"
			}
		},
		{
			"name": "Prow",
			"constant": "PROW",
			"env": "PROW_JOB_ID"
		},
		{
			"name": "ReleaseHub",
			"constant": "RELEASEHUB",
			"env": "RELEASE_BUILD_ID"
		},
		{
			"name": "Render",
			"constant": "RENDER",
			"env": "RENDER",
			"pr": { "IS_PULL_REQUEST": "true" }
		},
		{
			"name": "RWX",
			"constant": "RWX",
			"env": "RWX"
		},
		{
			"name": "Sail CI",
			"constant": "SAIL",
			"env": "SAILCI",
			"pr": "SAIL_PULL_REQUEST_NUMBER"
		},
		{
			"name": "Screwdriver",
			"constant": "SCREWDRIVER",
			"env": "SCREWDRIVER",
			"pr": {
				"env": "SD_PULL_REQUEST",
				"ne": "false"
			}
		},
		{
			"name": "Semaphore",
			"constant": "SEMAPHORE",
			"env": "SEMAPHORE",
			"pr": "PULL_REQUEST_NUMBER"
		},
		{
			"name": "Sourcehut",
			"constant": "SOURCEHUT",
			"env": { "CI_NAME": "sourcehut" }
		},
		{
			"name": "Strider CD",
			"constant": "STRIDER",
			"env": "STRIDER"
		},
		{
			"name": "TaskCluster",
			"constant": "TASKCLUSTER",
			"env": ["TASK_ID", "RUN_ID"]
		},
		{
			"name": "TeamCity",
			"constant": "TEAMCITY",
			"env": "TEAMCITY_VERSION"
		},
		{
			"name": "Travis CI",
			"constant": "TRAVIS",
			"env": "TRAVIS",
			"pr": {
				"env": "TRAVIS_PULL_REQUEST",
				"ne": "false"
			}
		},
		{
			"name": "Vela",
			"constant": "VELA",
			"env": "VELA",
			"pr": { "VELA_PULL_REQUEST": "1" }
		},
		{
			"name": "Vercel",
			"constant": "VERCEL",
			"env": { "any": ["NOW_BUILDER", "VERCEL"] },
			"pr": "VERCEL_GIT_PULL_REQUEST_ID"
		},
		{
			"name": "Visual Studio App Center",
			"constant": "APPCENTER",
			"env": "APPCENTER_BUILD_ID"
		},
		{
			"name": "Woodpecker",
			"constant": "WOODPECKER",
			"env": { "CI": "woodpecker" },
			"pr": { "CI_BUILD_EVENT": "pull_request" }
		},
		{
			"name": "Xcode Cloud",
			"constant": "XCODE_CLOUD",
			"env": "CI_XCODE_PROJECT",
			"pr": "CI_PULL_REQUEST_NUMBER"
		},
		{
			"name": "Xcode Server",
			"constant": "XCODE_SERVER",
			"env": "XCS"
		}
	];
}));
// ../../node_modules/.pnpm/ci-info@4.5.0/node_modules/ci-info/index.js
var require_ci_info = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports) => {
	const vendors = require_vendors();
	const env = process.env;
	Object.defineProperty(exports, "_vendors", { value: vendors.map(function(v) {
		return v.constant;
	}) });
	exports.name = null;
	exports.isPR = null;
	exports.id = null;
	if (env.CI !== "false") vendors.forEach(function(vendor) {
		const isCI = (Array.isArray(vendor.env) ? vendor.env : [vendor.env]).every(function(obj) {
			return checkEnv(obj);
		});
		exports[vendor.constant] = isCI;
		if (!isCI) return;
		exports.name = vendor.name;
		exports.isPR = checkPR(vendor);
		exports.id = vendor.constant;
	});
	exports.isCI = !!(env.CI !== "false" && (env.BUILD_ID || env.BUILD_NUMBER || env.CI || env.CI_APP_ID || env.CI_BUILD_ID || env.CI_BUILD_NUMBER || env.CI_NAME || env.CONTINUOUS_INTEGRATION || env.RUN_ID || exports.name || false));
	function checkEnv(obj) {
		if (typeof obj === "string") return !!env[obj];
		if ("env" in obj) return env[obj.env] && env[obj.env].includes(obj.includes);
		if ("any" in obj) return obj.any.some(function(k) {
			return !!env[k];
		});
		return Object.keys(obj).every(function(k) {
			return env[k] === obj[k];
		});
	}
	function checkPR(vendor) {
		switch (typeof vendor.pr) {
			case "string": return !!env[vendor.pr];
			case "object": if ("env" in vendor.pr) {
				if ("any" in vendor.pr) return vendor.pr.any.some(function(key) {
					return env[vendor.pr.env] === key;
				});
				else return vendor.pr.env in env && env[vendor.pr.env] !== vendor.pr.ne;
			} else if ("any" in vendor.pr) return vendor.pr.any.some(function(key) {
				return !!env[key];
			});
			else return checkEnv(vendor.pr);
			default: return null;
		}
	}
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/definitions/definitions.js
var require_definitions$1 = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const Definition = require_definition();
	const parseAllowScriptsList = require_parse_allow_scripts_list();
	const ciInfo = require_ci_info();
	const querystring = require("node:querystring");
	const { join } = require("node:path");
	const isWindows = process.platform === "win32";
	const { readFileSync } = require("node:fs");
	const maybeReadFile = (file) => {
		try {
			return readFileSync(file, "utf8");
		} catch (er) {
			if (er.code !== "ENOENT") throw er;
			return null;
		}
	};
	const buildOmitList = (obj) => {
		const include = obj.include || [];
		const omit = obj.omit || [];
		const only = obj.only;
		if (/^prod(uction)?$/.test(only) || obj.production) omit.push("dev");
		else if (obj.production === false) include.push("dev");
		if (/^dev/.test(obj.also)) include.push("dev");
		if (obj.dev) include.push("dev");
		if (obj.optional === false) omit.push("optional");
		else if (obj.optional === true) include.push("optional");
		obj.omit = [...new Set(omit)].filter((type) => !include.includes(type));
		obj.include = [...new Set(include)];
		if (obj.omit.includes("dev")) process.env.NODE_ENV = "production";
		return obj.omit;
	};
	const editor = process.env.EDITOR || process.env.VISUAL || (isWindows ? `${process.env.SYSTEMROOT}\\notepad.exe` : "vi");
	const shell = isWindows ? process.env.ComSpec || "cmd" : process.env.SHELL || "sh";
	const { networkInterfaces } = require("node:os");
	const getLocalAddresses = () => {
		try {
			return Object.values(networkInterfaces()).map((int) => int.map(({ address }) => address)).reduce((set, addrs) => set.concat(addrs), [null]);
		} catch (e) {
			return [null];
		}
	};
	const unicode = /UTF-?8$/i.test(process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG);
	const cache = `${isWindows && process.env.LOCALAPPDATA || "~"}/${isWindows ? "npm-cache" : ".npm"}`;
	const { semver: { type: Semver }, Umask: { type: Umask }, url: { type: url }, path: { type: path } } = require_type_defs();
	const flatten = (key, obj, flatOptions) => {
		const camel = key.replace(/-([a-z])/g, (_0, _1) => _1.toUpperCase());
		flatOptions[camel] = obj[key];
	};
	const definitions = {
		_auth: new Definition("_auth", {
			default: null,
			type: [null, String],
			description: `
    A basic-auth string to use when authenticating against the npm registry.
    This will ONLY be used to authenticate against the npm registry.  For other
    registries you will need to scope it like "//other-registry.tld/:_auth"

    Warning: This should generally not be set via a command-line option.  It
    is safer to use a registry-provided authentication bearer token stored in
    the ~/.npmrc file by running \`npm login\`.
  `,
			flatten
		}),
		access: new Definition("access", {
			default: null,
			defaultDescription: `
    'public' for new packages, existing packages it will not change the current level
  `,
			type: [
				null,
				"restricted",
				"public",
				"private"
			],
			description: `
    If you do not want your scoped package to be publicly viewable (and
    installable) set \`--access=restricted\`.

    Unscoped packages cannot be set to \`restricted\`.

    Note: This defaults to not changing the current access level for existing
    packages.  Specifying a value of \`restricted\` or \`public\` during
    publish will change the access for an existing package the same way that
    \`npm access set status\` would.

    The value \`private\` is an alias for \`restricted\`.
  `,
			flatten(key, obj, flatOptions) {
				const value = obj[key];
				flatOptions.access = value === "private" ? "restricted" : value;
			}
		}),
		all: new Definition("all", {
			default: false,
			type: Boolean,
			short: "a",
			description: `
    Show or act on all packages, not just the ones your project directly
    depends on. For \`npm outdated\` and \`npm ls\` this lists every outdated
    or installed package. For \`npm approve-scripts\` and \`npm deny-scripts\`
    it selects every package with pending install scripts.
  `,
			flatten
		}),
		"allow-same-version": new Definition("allow-same-version", {
			default: false,
			type: Boolean,
			description: `
    Prevents throwing an error when \`npm version\` is used to set the new
    version to the same value as the current version.
  `,
			flatten
		}),
		"allow-directory": new Definition("allow-directory", {
			default: "all",
			type: [
				"all",
				"none",
				"root"
			],
			description: `
      Limits the ability for npm to install dependencies from directories.
      That is, dependencies that point to a directory instead of a version or semver range.
      Please note that this could leave your tree incomplete and some packages may not function as intended or designed.
      Changing this setting will not remove dependencies that are already installed.

      \`all\` allows any directories to be installed.
      \`none\` prevents any directories from being installed.
      \`root\` only allows directories defined in your project's package.json to be installed.  Also allows directory dependencies to be used for other commands like \`npm view\`
  `,
			flatten
		}),
		"allow-file": new Definition("allow-file", {
			default: "all",
			type: [
				"all",
				"none",
				"root"
			],
			description: `
      Limits the ability for npm to install dependencies from tarball files.
      That is, dependencies that point to a local tarball file instead of a version or semver range.
      Please note that this could leave your tree incomplete and some packages may not function as intended or designed.
      Changing this setting will not remove dependencies that are already installed.

      \`all\` allows any tarball file to be installed.
      \`none\` prevents any tarball file from being installed.
      \`root\` only allows tarball files defined in your project's package.json to be installed.  Also allows tarball file dependencies to be used for other commands like \`npm view\`
  `,
			flatten
		}),
		"allow-git": new Definition("allow-git", {
			default: "all",
			type: [
				"all",
				"none",
				"root"
			],
			description: `
      Limits the ability for npm to fetch dependencies from git references.
      That is, dependencies that point to a git repo instead of a version or semver range.
      Please note that this could leave your tree incomplete and some packages may not function as intended or designed.
      Changing this setting will not remove dependencies that are already installed.

      \`all\` allows any git dependencies to be fetched and installed.
      \`none\` prevents any git dependencies from being fetched and installed.
      \`root\` only allows git dependencies defined in your project's package.json to be fetched and installed.  Also allows git dependencies to be fetched for other commands like \`npm view\`
  `,
			flatten
		}),
		"allow-remote": new Definition("allow-remote", {
			default: "all",
			type: [
				"all",
				"none",
				"root"
			],
			description: `
      Limits the ability for npm to fetch dependencies from urls.
      That is, dependencies that point to a tarball url instead of a version or semver range.
      Please note that this could leave your tree incomplete and some packages may not function as intended or designed.
      Changing this setting will not remove dependencies that are already installed.

      \`all\` allows any url to be installed.
      \`none\` prevents any url from being installed.
      \`root\` only allows urls defined in your project's package.json to be installed.  Also allows url dependencies to be used for other commands like \`npm view\`
  `,
			flatten
		}),
		"allow-scripts": new Definition("allow-scripts", {
			default: "",
			type: [String, Array],
			hint: "<package-list>",
			envExport: false,
			description: `
      Comma-separated list of packages whose install-time lifecycle scripts
      (\`preinstall\`, \`install\`, \`postinstall\`, and \`prepare\` for
      non-registry dependencies) are allowed to run.

      This setting is intended for one-off and global contexts: \`npm exec\`,
      \`npx\`, and \`npm install -g\`, where no project \`package.json\` is
      involved. For team-wide policy in a project, use the \`allowScripts\`
      field in \`package.json\` (which also supports explicit denials), or
      configure it in \`.npmrc\`. Passing \`--allow-scripts\` on the command
      line during a project-scoped \`npm install\`, \`ci\`, \`update\`, or
      \`rebuild\` is an error.

      Each name is matched against a dependency's resolved identity, not
      against the package's self-reported name. \`--ignore-scripts\` and
      \`--dangerously-allow-all-scripts\` both override this setting.
  `,
			flatten(key, obj, flatOptions) {
				flatOptions.allowScripts = parseAllowScriptsList(obj[key]);
			}
		}),
		also: new Definition("also", {
			default: null,
			type: [
				null,
				"dev",
				"development"
			],
			description: `
      When set to \`dev\` or \`development\`, this is an alias for
      \`--include=dev\`.
    `,
			deprecated: "Please use --include=dev instead.",
			flatten(key, obj, flatOptions) {
				definitions.omit.flatten("omit", obj, flatOptions);
			}
		}),
		audit: new Definition("audit", {
			default: true,
			type: Boolean,
			description: `
      When "true" submit audit reports alongside the current npm command to the
      default registry and all registries configured for scopes.  See the
      documentation for [\`npm audit\`](/commands/npm-audit) for details on what
      is submitted.
    `,
			flatten
		}),
		"audit-level": new Definition("audit-level", {
			default: null,
			type: [
				null,
				"info",
				"low",
				"moderate",
				"high",
				"critical",
				"none"
			],
			description: `
    The minimum level of vulnerability for \`npm audit\` to exit with
    a non-zero exit code.
    `,
			flatten
		}),
		"auth-type": new Definition("auth-type", {
			default: "web",
			type: ["legacy", "web"],
			description: `
      What authentication strategy to use with \`login\`.
      Note that if an \`otp\` config is given, this value will always be set to \`legacy\`.
    `,
			flatten
		}),
		before: new Definition("before", {
			default: null,
			hint: "<date>",
			type: [null, Date],
			description: `
      If passed to \`npm install\`, will rebuild the npm tree such that only
      versions that were available **on or before** the given date are
      installed.  If there are no versions available for the current set of
      dependencies, the command will error.

      If the requested version is a \`dist-tag\` and the given tag does not
      pass the \`--before\` filter, the most recent version less than or equal
      to that tag will be used. For example, \`foo@latest\` might install
      \`foo@1.2\` even though \`latest\` is \`2.0\`.

      If \`before\` and \`min-release-age\` are both set in the same source,
      \`before\` wins (an explicit absolute date overrides a relative window).
      Across sources, the standard precedence applies (cli > env > project >
      user > global), so a higher-priority source can always relax or
      override a lower-priority one.

      As with \`min-release-age\`, when this cutoff blocks a fix that
      \`npm audit fix\` would install, npm keeps the vulnerable version, warns,
      and exits with a non-zero code.

      Packages whose names match \`min-release-age-exclude\` are exempt from
      this filter.
    `,
			flatten
		}),
		"bin-links": new Definition("bin-links", {
			default: true,
			type: Boolean,
			description: `
      Tells npm to create symlinks (or \`.cmd\` shims on Windows) for package
      executables.

      Set to false to have it not do this.  This can be used to work around the
      fact that some file systems don't support symlinks, even on ostensibly
      Unix systems.
    `,
			flatten
		}),
		browser: new Definition("browser", {
			default: null,
			defaultDescription: `
    macOS: \`"open"\`, Windows: \`"start"\`, Others: \`"xdg-open"\`
    `,
			type: [
				null,
				Boolean,
				String
			],
			description: `
    The browser that is called by npm commands to open websites.

    Set to \`false\` to suppress browser behavior and instead print urls to
    terminal.

    Set to \`true\` to use default system URL opener.
    `,
			flatten
		}),
		"bypass-2fa": new Definition("bypass-2fa", {
			default: false,
			type: Boolean,
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      setting this to true will allow the token to bypass two-factor
      authentication. This is useful for automation and CI/CD workflows.
    `,
			flatten
		}),
		ca: new Definition("ca", {
			default: null,
			type: [
				null,
				String,
				Array
			],
			description: `
    The Certificate Authority signing certificate that is trusted for SSL
    connections to the registry. Values should be in PEM format (Windows
      calls it "Base-64 encoded X.509 (.CER)") with newlines replaced by the
    string "\\n". For example:

    \`\`\`ini
    ca="-----BEGIN CERTIFICATE-----\\nXXXX\\nXXXX\\n-----END CERTIFICATE-----"
    \`\`\`

    Set to \`null\` to only allow "known" registrars, or to a specific CA
    cert to trust only that specific signing authority.

    Multiple CAs can be trusted by specifying an array of certificates:

    \`\`\`ini
    ca[]="..."
    ca[]="..."
    \`\`\`

    See also the \`strict-ssl\` config.
  `,
			flatten
		}),
		cache: new Definition("cache", {
			default: cache,
			defaultDescription: `
      Windows: \`%LocalAppData%\\npm-cache\`, Posix: \`~/.npm\`
    `,
			type: path,
			description: `
      The location of npm's cache directory.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.cache = join(obj.cache, "_cacache");
				flatOptions.npxCache = join(obj.cache, "_npx");
				flatOptions.tufCache = join(obj.cache, "_tuf");
			}
		}),
		"cache-max": new Definition("cache-max", {
			default: 1e400,
			type: Number,
			description: `
      \`--cache-max=0\` is an alias for \`--prefer-online\`
    `,
			deprecated: `
      This option has been deprecated in favor of \`--prefer-online\`
    `,
			flatten(key, obj, flatOptions) {
				if (obj[key] <= 0) flatOptions.preferOnline = true;
			}
		}),
		"cache-min": new Definition("cache-min", {
			default: 0,
			type: Number,
			description: `
      \`--cache-min=9999 (or bigger)\` is an alias for \`--prefer-offline\`.
    `,
			deprecated: `
      This option has been deprecated in favor of \`--prefer-offline\`.
    `,
			flatten(key, obj, flatOptions) {
				if (obj[key] >= 9999) flatOptions.preferOffline = true;
			}
		}),
		cafile: new Definition("cafile", {
			default: null,
			type: path,
			description: `
      A path to a file containing one or multiple Certificate Authority signing
      certificates. Similar to the \`ca\` setting, but allows for multiple
      CA's, as well as for the CA information to be stored in a file on disk.
    `,
			flatten(key, obj, flatOptions) {
				if (!obj.cafile) return;
				const raw = maybeReadFile(obj.cafile);
				if (!raw) return;
				const delim = "-----END CERTIFICATE-----";
				flatOptions.ca = raw.replace(/\r\n/g, "\n").split(delim).filter((section) => section.trim()).map((section) => section.trimLeft() + delim);
			}
		}),
		call: new Definition("call", {
			default: "",
			type: String,
			short: "c",
			description: `
      Optional companion option for \`npm exec\`, \`npx\` that allows for
      specifying a custom command to be run along with the installed packages.

      \`\`\`bash
      npm exec --package yo --package generator-node --call "yo node"
      \`\`\`
    `,
			flatten
		}),
		cert: new Definition("cert", {
			default: null,
			type: [null, String],
			description: `
      A client certificate to pass when accessing the registry.  Values should
      be in PEM format (Windows calls it "Base-64 encoded X.509 (.CER)") with
      newlines replaced by the string "\\n". For example:

      \`\`\`ini
      cert="-----BEGIN CERTIFICATE-----\\nXXXX\\nXXXX\\n-----END CERTIFICATE-----"
      \`\`\`

      It is _not_ the path to a certificate file, though you can set a registry-scoped
      "certfile" path like "//other-registry.tld/:certfile=/path/to/cert.pem".
    `,
			deprecated: `
      \`key\` and \`cert\` are no longer used for most registry operations.
      Use registry scoped \`keyfile\` and \`certfile\` instead.
      Example:
      //other-registry.tld/:keyfile=/path/to/key.pem
      //other-registry.tld/:certfile=/path/to/cert.crt
    `,
			flatten
		}),
		cidr: new Definition("cidr", {
			default: null,
			type: [
				null,
				String,
				Array
			],
			description: `
      This is a list of CIDR address to be used when configuring limited access
      tokens with the \`npm token create\` command.
    `,
			flatten
		}),
		color: new Definition("color", {
			default: !process.env.NO_COLOR || process.env.NO_COLOR === "0",
			usage: "--color|--no-color|--color always",
			defaultDescription: `
      true unless the NO_COLOR environ is set to something other than '0'
    `,
			type: ["always", Boolean],
			description: `
      If false, never shows colors.  If \`"always"\` then always shows colors.
      If true, then only prints color codes for tty file descriptors.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.color = !obj.color ? false : obj.color === "always" ? true : !!process.stdout.isTTY;
				flatOptions.logColor = !obj.color ? false : obj.color === "always" ? true : !!process.stderr.isTTY;
			}
		}),
		"commit-hooks": new Definition("commit-hooks", {
			default: true,
			type: Boolean,
			description: `
      Run git commit hooks when using the \`npm version\` command.
    `,
			flatten
		}),
		cpu: new Definition("cpu", {
			default: null,
			type: [null, String],
			description: `
      Override CPU architecture of native modules to install.
      Acceptable values are same as \`cpu\` field of package.json,
      which comes from \`process.arch\`.
    `,
			flatten
		}),
		"dangerously-allow-all-scripts": new Definition("dangerously-allow-all-scripts", {
			default: false,
			type: Boolean,
			description: `
      If \`true\`, bypass the \`allowScripts\` policy entirely and run every
      dependency install script regardless of whether it was approved or
      denied. Intended as a migration escape hatch only; its use is strongly
      discouraged. \`--ignore-scripts\` still takes precedence over this
      setting.
    `,
			flatten
		}),
		depth: new Definition("depth", {
			default: null,
			defaultDescription: `
      \`Infinity\` if \`--all\` is set; otherwise, \`0\`
    `,
			type: [null, Number],
			description: `
      The depth to go when recursing packages for \`npm ls\`.

      If not set, \`npm ls\` will show only the immediate dependencies of the
      root project.  If \`--all\` is set, then npm will show all dependencies
      by default.
    `,
			flatten
		}),
		description: new Definition("description", {
			default: true,
			type: Boolean,
			usage: "--no-description",
			description: `
      Show the description in \`npm search\`
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.search = flatOptions.search || { limit: 20 };
				flatOptions.search[key] = obj[key];
			}
		}),
		dev: new Definition("dev", {
			default: false,
			type: Boolean,
			description: `
      Alias for \`--include=dev\`.
    `,
			deprecated: "Please use --include=dev instead.",
			flatten(key, obj, flatOptions) {
				definitions.omit.flatten("omit", obj, flatOptions);
			}
		}),
		diff: new Definition("diff", {
			default: [],
			hint: "<package-spec>",
			type: [String, Array],
			description: `
      Define arguments to compare in \`npm diff\`.
    `,
			flatten
		}),
		"diff-ignore-all-space": new Definition("diff-ignore-all-space", {
			default: false,
			type: Boolean,
			description: `
      Ignore whitespace when comparing lines in \`npm diff\`.
    `,
			flatten
		}),
		"diff-name-only": new Definition("diff-name-only", {
			default: false,
			type: Boolean,
			description: `
      Prints only filenames when using \`npm diff\`.
    `,
			flatten
		}),
		"diff-no-prefix": new Definition("diff-no-prefix", {
			default: false,
			type: Boolean,
			description: `
      Do not show any source or destination prefix in \`npm diff\` output.

      Note: this causes \`npm diff\` to ignore the \`--diff-src-prefix\` and
      \`--diff-dst-prefix\` configs.
    `,
			flatten
		}),
		"diff-dst-prefix": new Definition("diff-dst-prefix", {
			default: "b/",
			hint: "<path>",
			type: String,
			description: `
      Destination prefix to be used in \`npm diff\` output.
    `,
			flatten
		}),
		"diff-src-prefix": new Definition("diff-src-prefix", {
			default: "a/",
			hint: "<path>",
			type: String,
			description: `
      Source prefix to be used in \`npm diff\` output.
    `,
			flatten
		}),
		"diff-text": new Definition("diff-text", {
			default: false,
			type: Boolean,
			description: `
      Treat all files as text in \`npm diff\`.
    `,
			flatten
		}),
		"diff-unified": new Definition("diff-unified", {
			default: 3,
			type: Number,
			description: `
      The number of lines of context to print in \`npm diff\`.
    `,
			flatten
		}),
		"dry-run": new Definition("dry-run", {
			default: false,
			type: Boolean,
			description: `
      Indicates that you don't want npm to make any changes and that it should
      only report what it would have done.  This can be passed into any of the
      commands that modify your local installation, eg, \`install\`,
      \`update\`, \`dedupe\`, \`uninstall\`, as well as \`pack\` and
      \`publish\`.

      Note: This is NOT honored by other network related commands, eg
      \`dist-tags\`, \`owner\`, etc.
    `,
			flatten
		}),
		editor: new Definition("editor", {
			default: editor,
			defaultDescription: `
      The EDITOR or VISUAL environment variables, or '%SYSTEMROOT%\\notepad.exe' on Windows,
      or 'vi' on Unix systems
    `,
			type: String,
			description: `
      The command to run for \`npm edit\` and \`npm config edit\`.
    `,
			flatten
		}),
		"engine-strict": new Definition("engine-strict", {
			default: false,
			type: Boolean,
			description: `
      If set to true, then npm will stubbornly refuse to install (or even
      consider installing) any package that claims to not be compatible with
      the current Node.js version.

      This can be overridden by setting the \`--force\` flag.
    `,
			flatten
		}),
		"expect-result-count": new Definition("expect-result-count", {
			default: null,
			type: [null, Number],
			hint: "<count>",
			exclusive: ["expect-results"],
			description: `
      Tells to expect a specific number of results from the command.
    `
		}),
		"expect-results": new Definition("expect-results", {
			default: null,
			type: [null, Boolean],
			exclusive: ["expect-result-count"],
			description: `
      Tells npm whether or not to expect results from the command.
      Can be either true (expect some results) or false (expect no results).
    `
		}),
		expires: new Definition("expires", {
			default: null,
			type: [null, Number],
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      this sets the expiration in days. If not specified, the server
      will determine the default expiration.
    `,
			flatten
		}),
		"fetch-retries": new Definition("fetch-retries", {
			default: 2,
			type: Number,
			description: `
      The "retries" config for the \`retry\` module to use when fetching
      packages from the registry.

      npm will retry idempotent read requests to the registry in the case
      of network failures or 5xx HTTP errors.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.retry = flatOptions.retry || {};
				flatOptions.retry.retries = obj[key];
			}
		}),
		"fetch-retry-factor": new Definition("fetch-retry-factor", {
			default: 10,
			type: Number,
			description: `
      The "factor" config for the \`retry\` module to use when fetching
      packages.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.retry = flatOptions.retry || {};
				flatOptions.retry.factor = obj[key];
			}
		}),
		"fetch-retry-maxtimeout": new Definition("fetch-retry-maxtimeout", {
			default: 6e4,
			defaultDescription: "60000 (1 minute)",
			type: Number,
			description: `
      The "maxTimeout" config for the \`retry\` module to use when fetching
      packages.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.retry = flatOptions.retry || {};
				flatOptions.retry.maxTimeout = obj[key];
			}
		}),
		"fetch-retry-mintimeout": new Definition("fetch-retry-mintimeout", {
			default: 1e4,
			defaultDescription: "10000 (10 seconds)",
			type: Number,
			description: `
      The "minTimeout" config for the \`retry\` module to use when fetching
      packages.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.retry = flatOptions.retry || {};
				flatOptions.retry.minTimeout = obj[key];
			}
		}),
		"fetch-timeout": new Definition("fetch-timeout", {
			default: 3e5,
			defaultDescription: `300000 (5 minutes)`,
			type: Number,
			description: `
      The maximum amount of time to wait for HTTP requests to complete.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.timeout = obj[key];
			}
		}),
		force: new Definition("force", {
			default: false,
			type: Boolean,
			short: "f",
			description: `
      Removes various protections against unfortunate side effects, common
      mistakes, unnecessary performance degradation, and malicious input.

      * Allow clobbering non-npm files in global installs.
      * Allow the \`npm version\` command to work on an unclean git repository.
      * Allow deleting the cache folder with \`npm cache clean\`.
      * Allow installing packages that have an \`engines\` declaration
        requiring a different version of npm.
      * Allow installing packages that have an \`engines\` declaration
        requiring a different version of \`node\`, even if \`--engine-strict\`
        is enabled.
      * Allow \`npm audit fix\` to install modules outside your stated
        dependency range (including SemVer-major changes).
      * Allow unpublishing all versions of a published package.
      * Allow conflicting peerDependencies to be installed in the root project.
      * Implicitly set \`--yes\` during \`npm init\`.
      * Allow clobbering existing values in \`npm pkg\`
      * Allow unpublishing of entire packages (not just a single version).

      If you don't have a clear idea of what you want to do, it is strongly
      recommended that you do not use this option!
    `,
			flatten
		}),
		"foreground-scripts": new Definition("foreground-scripts", {
			default: false,
			defaultDescription: `\`false\` unless when using \`npm pack\` or \`npm publish\` where it
    defaults to \`true\``,
			type: Boolean,
			description: `
      Run all build scripts (ie, \`preinstall\`, \`install\`, and
      \`postinstall\`) scripts for installed packages in the foreground
      process, sharing standard input, output, and error with the main npm
      process.

      Note that this will generally make installs run slower, and be much
      noisier, but can be useful for debugging.
    `,
			flatten
		}),
		"format-package-lock": new Definition("format-package-lock", {
			default: true,
			type: Boolean,
			description: `
      Format \`package-lock.json\` or \`npm-shrinkwrap.json\` as a human
      readable file.
    `,
			flatten
		}),
		fund: new Definition("fund", {
			default: true,
			type: Boolean,
			description: `
      When "true" displays the message at the end of each \`npm install\`
      acknowledging the number of dependencies looking for funding.
      See [\`npm fund\`](/commands/npm-fund) for details.
    `,
			flatten
		}),
		git: new Definition("git", {
			default: "git",
			type: String,
			description: `
      The command to use for git commands.  If git is installed on the
      computer, but is not in the \`PATH\`, then set this to the full path to
      the git binary.
    `,
			flatten
		}),
		"git-tag-version": new Definition("git-tag-version", {
			default: true,
			type: Boolean,
			description: `
      Tag the commit when using the \`npm version\` command.  Setting this to
      false results in no commit being made at all.
    `,
			flatten
		}),
		global: new Definition("global", {
			default: false,
			type: Boolean,
			short: "g",
			description: `
      Operates in "global" mode, so that packages are installed into the
      \`prefix\` folder instead of the current working directory.  See
      [folders](/configuring-npm/folders) for more on the differences in
      behavior.

      * packages are installed into the \`{prefix}/lib/node_modules\` folder,
        instead of the current working directory.
      * bin files are linked to \`{prefix}/bin\`
      * man pages are linked to \`{prefix}/share/man\`
    `,
			flatten: (key, obj, flatOptions) => {
				flatten(key, obj, flatOptions);
				if (flatOptions.global) flatOptions.location = "global";
			}
		}),
		globalconfig: new Definition("globalconfig", {
			type: path,
			default: "",
			defaultDescription: `
      The global --prefix setting plus 'etc/npmrc'. For example,
      '/usr/local/etc/npmrc'
    `,
			description: `
      The config file to read for global config options.
    `,
			flatten
		}),
		"global-style": new Definition("global-style", {
			default: false,
			type: Boolean,
			description: `
      Only install direct dependencies in the top level \`node_modules\`,
      but hoist on deeper dependencies.
      Sets \`--install-strategy=shallow\`.
    `,
			deprecated: `
      This option has been deprecated in favor of \`--install-strategy=shallow\`
    `,
			flatten(key, obj, flatOptions) {
				if (obj[key]) {
					obj["install-strategy"] = "shallow";
					flatOptions.installStrategy = "shallow";
				}
			}
		}),
		heading: new Definition("heading", {
			default: "npm",
			type: String,
			description: `
      The string that starts all the debugging log output.
    `,
			flatten
		}),
		"https-proxy": new Definition("https-proxy", {
			default: null,
			type: [null, url],
			description: `
      A proxy to use for outgoing https requests. If the \`HTTPS_PROXY\` or
      \`https_proxy\` or \`HTTP_PROXY\` or \`http_proxy\` environment variables
      are set, proxy settings will be honored by the underlying
      \`make-fetch-happen\` library.
    `,
			flatten
		}),
		"if-present": new Definition("if-present", {
			default: false,
			type: Boolean,
			envExport: false,
			description: `
      If true, npm will not exit with an error code when \`run\` is
      invoked for a script that isn't defined in the \`scripts\` section of
      \`package.json\`. This option can be used when it's desirable to
      optionally run a script when it's present and fail if the script fails.
      This is useful, for example, when running scripts that may only apply for
      some builds in an otherwise generic CI setup.
    `,
			flatten
		}),
		"ignore-scripts": new Definition("ignore-scripts", {
			default: false,
			type: Boolean,
			description: `
      If true, npm does not run scripts specified in package.json files.

      Note that commands explicitly intended to run a particular script, such
      as \`npm start\`, \`npm stop\`, \`npm restart\`, \`npm test\`, and \`npm
      run\` will still run their intended script if \`ignore-scripts\` is
      set, but they will *not* run any pre- or post-scripts.
    `,
			flatten
		}),
		include: new Definition("include", {
			default: [],
			type: [
				Array,
				"prod",
				"dev",
				"optional",
				"peer"
			],
			description: `
      Option that allows for defining which types of dependencies to install.

      This is the inverse of \`--omit=<type>\`.

      Dependency types specified in \`--include\` will not be omitted,
      regardless of the order in which omit/include are specified on the
      command-line.
    `,
			flatten(key, obj, flatOptions) {
				definitions.omit.flatten("omit", obj, flatOptions);
			}
		}),
		"include-staged": new Definition("include-staged", {
			default: false,
			type: Boolean,
			description: `
      Allow installing "staged" published packages, as defined by [npm RFC PR
      #92](https://github.com/npm/rfcs/pull/92).

      This is experimental, and not implemented by the npm public registry.
    `,
			flatten
		}),
		"include-workspace-root": new Definition("include-workspace-root", {
			default: false,
			type: Boolean,
			envExport: false,
			description: `
      Include the workspace root when workspaces are enabled for a command.

      When false, specifying individual workspaces via the \`workspace\` config,
      or all workspaces via the \`workspaces\` flag, will cause npm to operate only
      on the specified workspaces, and not on the root project.
    `,
			flatten
		}),
		"include-attestations": new Definition("include-attestations", {
			default: false,
			type: Boolean,
			description: `
      When used with \`npm audit signatures --json\`, includes the full
      sigstore attestation bundles in the JSON output for each verified
      package. The bundles contain DSSE envelopes, verification material,
      and transparency log entries.
    `,
			flatten
		}),
		"init-author-email": new Definition("init-author-email", {
			default: "",
			hint: "<email>",
			type: String,
			description: `
      The value \`npm init\` should use by default for the package author's
      email.
    `
		}),
		"init-author-name": new Definition("init-author-name", {
			default: "",
			hint: "<name>",
			type: String,
			description: `
      The value \`npm init\` should use by default for the package author's name.
    `
		}),
		"init-author-url": new Definition("init-author-url", {
			default: "",
			type: ["", url],
			hint: "<url>",
			description: `
      The value \`npm init\` should use by default for the package author's homepage.
    `
		}),
		"init-license": new Definition("init-license", {
			default: "ISC",
			hint: "<license>",
			type: String,
			description: `
      The value \`npm init\` should use by default for the package license.
    `
		}),
		"init-module": new Definition("init-module", {
			default: "~/.npm-init.js",
			type: path,
			hint: "<module>",
			description: `
      A module that will be loaded by the \`npm init\` command.  See the
      documentation for the
      [init-package-json](https://github.com/npm/init-package-json) module for
      more information, or [npm init](/commands/npm-init).
    `
		}),
		"init-type": new Definition("init-type", {
			default: "commonjs",
			type: String,
			hint: "<type>",
			description: `
      The value that \`npm init\` should use by default for the package.json type field.
    `
		}),
		"init-version": new Definition("init-version", {
			default: "1.0.0",
			type: Semver,
			hint: "<version>",
			description: `
      The value that \`npm init\` should use by default for the package
      version number, if not already set in package.json.
    `
		}),
		"init-private": new Definition("init-private", {
			default: false,
			type: Boolean,
			description: `
      The value \`npm init\` should use by default for the package's private flag.
    `,
			flatten
		}),
		"init.author.email": new Definition("init.author.email", {
			default: "",
			type: String,
			deprecated: `
      Use \`--init-author-email\` instead.`,
			description: `
      Alias for \`--init-author-email\`
    `
		}),
		"init.author.name": new Definition("init.author.name", {
			default: "",
			type: String,
			deprecated: `
      Use \`--init-author-name\` instead.
    `,
			description: `
      Alias for \`--init-author-name\`
    `
		}),
		"init.author.url": new Definition("init.author.url", {
			default: "",
			type: ["", url],
			deprecated: `
      Use \`--init-author-url\` instead.
    `,
			description: `
      Alias for \`--init-author-url\`
    `
		}),
		"init.license": new Definition("init.license", {
			default: "ISC",
			type: String,
			deprecated: `
      Use \`--init-license\` instead.
    `,
			description: `
      Alias for \`--init-license\`
    `
		}),
		"init.module": new Definition("init.module", {
			default: "~/.npm-init.js",
			type: path,
			deprecated: `
      Use \`--init-module\` instead.
    `,
			description: `
      Alias for \`--init-module\`
    `
		}),
		"init.version": new Definition("init.version", {
			default: "1.0.0",
			type: Semver,
			deprecated: `
      Use \`--init-version\` instead.
    `,
			description: `
      Alias for \`--init-version\`
    `
		}),
		"install-links": new Definition("install-links", {
			default: false,
			type: Boolean,
			description: `
      When set file: protocol dependencies will be packed and installed as
      regular dependencies instead of creating a symlink. This option has
      no effect on workspaces.
    `,
			flatten
		}),
		"install-strategy": new Definition("install-strategy", {
			default: "hoisted",
			type: [
				"hoisted",
				"nested",
				"shallow",
				"linked"
			],
			description: `
      Sets the strategy for installing packages in node_modules.
      hoisted (default): Install non-duplicated in top-level, and duplicated as
        necessary within directory structure.
      nested: (formerly --legacy-bundling) install in place, no hoisting.
      shallow (formerly --global-style) only install direct deps at top-level.
      linked: install in node_modules/.store, link in place, unhoisted.

      We recommend that package authors use \`--install-strategy=linked\`
      during development to catch undeclared ("phantom") dependencies before
      publishing: the isolated layout only exposes a package's declared
      dependencies, so an \`import\` of a package that was never added to
      \`package.json\` can fail instead of resolving by accident and shipping
      broken. See [Catching undeclared ("phantom")
      dependencies](/using-npm/developers#catching-undeclared-phantom-dependencies).
    `,
			flatten
		}),
		json: new Definition("json", {
			default: false,
			type: Boolean,
			description: `
      Whether or not to output JSON data, rather than the normal output.

      * In \`npm pkg set\` it enables parsing set values with JSON.parse()
      before saving them to your \`package.json\`.

      Not supported by all npm commands.
    `,
			flatten
		}),
		key: new Definition("key", {
			default: null,
			type: [null, String],
			description: `
      A client key to pass when accessing the registry.  Values should be in
      PEM format with newlines replaced by the string "\\n". For example:

      \`\`\`ini
      key="-----BEGIN PRIVATE KEY-----\\nXXXX\\nXXXX\\n-----END PRIVATE KEY-----"
      \`\`\`

      It is _not_ the path to a key file, though you can set a registry-scoped
      "keyfile" path like "//other-registry.tld/:keyfile=/path/to/key.pem".
    `,
			deprecated: `
      \`key\` and \`cert\` are no longer used for most registry operations.
      Use registry scoped \`keyfile\` and \`certfile\` instead.
      Example:
      //other-registry.tld/:keyfile=/path/to/key.pem
      //other-registry.tld/:certfile=/path/to/cert.crt
    `,
			flatten
		}),
		"legacy-bundling": new Definition("legacy-bundling", {
			default: false,
			type: Boolean,
			description: `
      Instead of hoisting package installs in \`node_modules\`, install packages
      in the same manner that they are depended on. This may cause very deep
      directory structures and duplicate package installs as there is no
      de-duplicating.
      Sets \`--install-strategy=nested\`.
    `,
			deprecated: `
      This option has been deprecated in favor of \`--install-strategy=nested\`
    `,
			flatten(key, obj, flatOptions) {
				if (obj[key]) {
					obj["install-strategy"] = "nested";
					flatOptions.installStrategy = "nested";
				}
			}
		}),
		"legacy-peer-deps": new Definition("legacy-peer-deps", {
			default: false,
			type: Boolean,
			description: `
      Causes npm to completely ignore \`peerDependencies\` when building a
      package tree, as in npm versions 3 through 6.

      If a package cannot be installed because of overly strict
      \`peerDependencies\` that collide, it provides a way to move forward
      resolving the situation.

      This differs from \`--omit=peer\`, in that \`--omit=peer\` will avoid
      unpacking \`peerDependencies\` on disk, but will still design a tree such
      that \`peerDependencies\` _could_ be unpacked in a correct place.

      Use of \`legacy-peer-deps\` is not recommended, as it will not enforce
      the \`peerDependencies\` contract that meta-dependencies may rely on.
    `,
			flatten
		}),
		libc: new Definition("libc", {
			default: null,
			type: [null, String],
			description: `
      Override libc of native modules to install.
      Acceptable values are same as \`libc\` field of package.json
    `,
			flatten
		}),
		link: new Definition("link", {
			default: false,
			type: Boolean,
			description: `
      Used with \`npm ls\`, limiting output to only those packages that are
      linked.
    `
		}),
		"local-address": new Definition("local-address", {
			default: null,
			type: getLocalAddresses(),
			typeDescription: "IP Address",
			description: `
      The IP address of the local interface to use when making connections to
      the npm registry.  Must be IPv4 in versions of Node prior to 0.12.
    `,
			flatten
		}),
		location: new Definition("location", {
			default: "user",
			short: "L",
			type: [
				"global",
				"user",
				"project"
			],
			defaultDescription: `
      "user" unless \`--global\` is passed, which will also set this value to "global"
    `,
			description: `
      When passed to \`npm config\` this refers to which config file to use.

      When set to "global" mode, packages are installed into the \`prefix\` folder
      instead of the current working directory. See
      [folders](/configuring-npm/folders) for more on the differences in behavior.

      * packages are installed into the \`{prefix}/lib/node_modules\` folder,
        instead of the current working directory.
      * bin files are linked to \`{prefix}/bin\`
      * man pages are linked to \`{prefix}/share/man\`
    `,
			flatten: (key, obj, flatOptions) => {
				flatten(key, obj, flatOptions);
				if (flatOptions.global) flatOptions.location = "global";
				if (obj.location === "global") flatOptions.global = true;
			}
		}),
		"lockfile-version": new Definition("lockfile-version", {
			default: null,
			type: [
				null,
				1,
				2,
				3,
				"1",
				"2",
				"3"
			],
			defaultDescription: `
      Version 3 if no lockfile, auto-converting v1 lockfiles to v3; otherwise,
      maintain current lockfile version.`,
			description: `
      Set the lockfile format version to be used in package-lock.json and
      npm-shrinkwrap-json files.  Possible options are:

      1: The lockfile version used by npm versions 5 and 6.  Lacks some data that
      is used during the install, resulting in slower and possibly less
      deterministic installs.  Prevents lockfile churn when interoperating with
      older npm versions.

      2: The default lockfile version used by npm version 7 and 8.  Includes both
      the version 1 lockfile data and version 3 lockfile data, for maximum
      determinism and interoperability, at the expense of more bytes on disk.

      3: Only the new lockfile information introduced in npm version 7.  Smaller
      on disk than lockfile version 2, but not interoperable with older npm
      versions.  Ideal if all users are on npm version 7 and higher.
    `,
			flatten: (key, obj, flatOptions) => {
				flatOptions.lockfileVersion = obj[key] && parseInt(obj[key], 10);
			}
		}),
		loglevel: new Definition("loglevel", {
			default: "notice",
			type: [
				"silent",
				"error",
				"warn",
				"notice",
				"http",
				"info",
				"verbose",
				"silly"
			],
			description: `
      What level of logs to report.  All logs are written to a debug log,
      with the path to that file printed if the execution of a command fails.

      Any logs of a higher level than the setting are shown. The default is
      "notice".

      See also the \`foreground-scripts\` config.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.silent = obj[key] === "silent";
			}
		}),
		"logs-dir": new Definition("logs-dir", {
			default: null,
			type: [null, path],
			defaultDescription: `
      A directory named \`_logs\` inside the cache
  `,
			description: `
      The location of npm's log directory.  See [\`npm
      logging\`](/using-npm/logging) for more information.
    `
		}),
		"logs-max": new Definition("logs-max", {
			default: 10,
			type: Number,
			description: `
      The maximum number of log files to store.

      If set to 0, no log files will be written for the current run.
    `
		}),
		long: new Definition("long", {
			default: false,
			type: Boolean,
			short: "l",
			description: `
      Show extended information in \`ls\`, \`search\`, and \`help-search\`.
    `
		}),
		name: new Definition("name", {
			default: null,
			type: [null, String],
			hint: "<name>",
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      this sets the name/description for the token.
    `,
			flatten
		}),
		maxsockets: new Definition("maxsockets", {
			default: 15,
			type: Number,
			description: `
      The maximum number of connections to use per origin (protocol/host/port
      combination).
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.maxSockets = obj[key];
			}
		}),
		message: new Definition("message", {
			default: "%s",
			type: String,
			short: "m",
			description: `
      Commit message which is used by \`npm version\` when creating version commit.

      Any "%s" in the message will be replaced with the version number.
    `,
			flatten
		}),
		"min-release-age": new Definition("min-release-age", {
			default: null,
			hint: "<days>",
			type: [null, Number],
			envExport: false,
			description: `
       If set, npm will build the npm tree such that only versions that were
       available more than the given number of days ago will be installed.  If
       there are no versions available for the current set of dependencies, the
       command will error.

       This flag is a complement to \`before\`, which accepts an exact date
       instead of a relative number of days. The two may coexist (e.g.
       \`min-release-age\` in your \`.npmrc\` is preserved when npm internally
       spawns a sub-process with \`--before\` while preparing a \`git:\` or
       \`github:\` dependency); when both apply, \`before\` wins within a
       single source and across sources the standard precedence rules apply.

       When this window stops \`npm audit fix\` from installing a patched
       version (because the fix was published too recently), npm keeps the
       package at its vulnerable version, warns that the fix was blocked, and
       exits with a non-zero code. To install the fix, add the package to
       \`min-release-age-exclude\`, or relax \`min-release-age\` or \`before\`.

       Packages whose names match \`min-release-age-exclude\` are exempt from
       this filter.
    `,
			flatten: (key, obj, flatOptions) => {
				const age = obj["min-release-age"];
				if (age != null && !Object.hasOwn(obj, "before")) flatOptions.before = age ? /* @__PURE__ */ new Date(Date.now() - 864e5 * age) : null;
			}
		}),
		"min-release-age-exclude": new Definition("min-release-age-exclude", {
			default: [],
			hint: "<pkg|glob>",
			type: [Array, String],
			envExport: false,
			description: `
       A list of package names or \`minimatch\` glob patterns that are exempt
       from the \`min-release-age\` (and \`before\`) filter. A matching package
       can always resolve to its newest version, even when a release-age window
       is set.

       For example, to apply a release-age window to third-party dependencies
       while letting internally maintained packages update immediately:

       \`\`\`
       min-release-age=7
       min-release-age-exclude[]=@myorg/*
       min-release-age-exclude[]=my-internal-pkg
       \`\`\`

       Only the named package is exempt; its own dependencies still follow the
       release-age policy unless they also match a pattern. Patterns match
       against the package name, so \`@myorg/*\` matches \`@myorg/shared-utils\`.

       Excluding a package does not change which registry it is fetched from. You
       should own your private scope on the public registry so that nobody else
       can publish a package with the same name.
    `,
			flatten: (key, obj, flatOptions) => {
				const list = obj[key].flatMap((v) => String(v).split(",")).map((v) => v.trim()).filter(Boolean);
				flatOptions.minReleaseAgeExclude = [...new Set(list)];
			}
		}),
		"node-gyp": new Definition("node-gyp", {
			default: (() => {
				try {
					return require.resolve("node-gyp/bin/node-gyp.js");
				} catch {
					return "";
				}
			})(),
			defaultDescription: `
      The path to the node-gyp bin that ships with npm
    `,
			type: path,
			description: `
      This is the location of the "node-gyp" bin.  By default it uses one that ships with npm itself.

      You can use this config to specify your own "node-gyp" to run when it is required to build a package.
    `,
			flatten
		}),
		"node-options": new Definition("node-options", {
			default: null,
			type: [null, String],
			description: `
      Options to pass through to Node.js via the \`NODE_OPTIONS\` environment
      variable.  This does not impact how npm itself is executed but it does
      impact how lifecycle scripts are called.
    `
		}),
		noproxy: new Definition("noproxy", {
			default: "",
			defaultDescription: `
      The value of the NO_PROXY environment variable
    `,
			type: [String, Array],
			description: `
      Domain extensions that should bypass any proxies.

      Also accepts a comma-delimited string.
    `,
			flatten(key, obj, flatOptions) {
				if (Array.isArray(obj[key])) flatOptions.noProxy = obj[key].join(",");
				else flatOptions.noProxy = obj[key];
			}
		}),
		offline: new Definition("offline", {
			default: false,
			type: Boolean,
			description: `
      Force offline mode: no network requests will be done during install. To allow
      the CLI to fill in missing cache data, see \`--prefer-offline\`.
    `,
			flatten
		}),
		omit: new Definition("omit", {
			default: process.env.NODE_ENV === "production" ? ["dev"] : [],
			defaultDescription: `
      'dev' if the \`NODE_ENV\` environment variable is set to 'production';
      otherwise, empty.
    `,
			type: [
				Array,
				"dev",
				"optional",
				"peer"
			],
			description: `
      Dependency types to omit from the installation tree on disk.

      Note that these dependencies _are_ still resolved and added to the
      \`package-lock.json\` or \`npm-shrinkwrap.json\` file.  They are just
      not physically installed on disk.

      If a package type appears in both the \`--include\` and \`--omit\`
      lists, then it will be included.

      If the resulting omit list includes \`'dev'\`, then the \`NODE_ENV\`
      environment variable will be set to \`'production'\` for all lifecycle
      scripts.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.omit = buildOmitList(obj);
			}
		}),
		"omit-lockfile-registry-resolved": new Definition("omit-lockfile-registry-resolved", {
			default: false,
			type: Boolean,
			description: `
      This option causes npm to create lock files without a \`resolved\` key for
      registry dependencies. Subsequent installs will need to resolve tarball
      endpoints with the configured registry, likely resulting in a longer install
      time.
    `,
			flatten
		}),
		only: new Definition("only", {
			default: null,
			type: [
				null,
				"prod",
				"production"
			],
			deprecated: `
      Use \`--omit=dev\` to omit dev dependencies from the install.
    `,
			description: `
      When set to \`prod\` or \`production\`, this is an alias for
      \`--omit=dev\`.
    `,
			flatten(key, obj, flatOptions) {
				definitions.omit.flatten("omit", obj, flatOptions);
			}
		}),
		orgs: new Definition("orgs", {
			default: null,
			type: [
				null,
				String,
				Array
			],
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      this limits the token access to specific organizations.
    `,
			flatten
		}),
		optional: new Definition("optional", {
			default: null,
			type: [null, Boolean],
			deprecated: `
      Use \`--omit=optional\` to exclude optional dependencies, or
      \`--include=optional\` to include them.

      Default value does install optional deps unless otherwise omitted.
    `,
			description: `
      Alias for --include=optional or --omit=optional
    `,
			flatten(key, obj, flatOptions) {
				definitions.omit.flatten("omit", obj, flatOptions);
			}
		}),
		os: new Definition("os", {
			default: null,
			type: [null, String],
			description: `
      Override OS of native modules to install.
      Acceptable values are same as \`os\` field of package.json,
      which comes from \`process.platform\`.
    `,
			flatten
		}),
		otp: new Definition("otp", {
			default: null,
			type: [null, String],
			description: `
      This is a one-time password from a two-factor authenticator.  It's needed
      when publishing or changing package permissions with \`npm access\`.

      If not set, and a registry response fails with a challenge for a one-time
      password, npm will prompt on the command line for one.
    `,
			flatten(key, obj, flatOptions) {
				flatten(key, obj, flatOptions);
				if (obj.otp) {
					obj["auth-type"] = "legacy";
					flatten("auth-type", obj, flatOptions);
				}
			}
		}),
		package: new Definition("package", {
			default: [],
			hint: "<package-spec>",
			type: [String, Array],
			description: `
      The package or packages to install for [\`npm exec\`](/commands/npm-exec)
    `,
			flatten
		}),
		"package-lock": new Definition("package-lock", {
			default: true,
			type: Boolean,
			description: `
      If set to false, then ignore \`package-lock.json\` files when installing.
      This will also prevent _writing_ \`package-lock.json\` if \`save\` is
      true.
    `,
			flatten: (key, obj, flatOptions) => {
				flatten(key, obj, flatOptions);
				if (flatOptions.packageLockOnly) flatOptions.packageLock = true;
			}
		}),
		"package-lock-only": new Definition("package-lock-only", {
			default: false,
			type: Boolean,
			description: `
      If set to true, the current operation will only use the \`package-lock.json\`,
      ignoring \`node_modules\`.

      For \`update\` this means only the \`package-lock.json\` will be updated,
      instead of checking \`node_modules\` and downloading dependencies.

      For \`list\` this means the output will be based on the tree described by the
      \`package-lock.json\`, rather than the contents of \`node_modules\`.
    `,
			flatten: (key, obj, flatOptions) => {
				flatten(key, obj, flatOptions);
				if (flatOptions.packageLockOnly) flatOptions.packageLock = true;
			}
		}),
		"pack-destination": new Definition("pack-destination", {
			default: ".",
			type: String,
			description: `
      Directory in which \`npm pack\` will save tarballs.
    `,
			flatten
		}),
		packages: new Definition("packages", {
			default: [],
			type: [
				null,
				String,
				Array
			],
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      this limits the token access to specific packages.
    `,
			flatten
		}),
		parseable: new Definition("parseable", {
			default: false,
			type: Boolean,
			short: "p",
			description: `
      Output parseable results from commands that write to standard output. For
      \`npm search\`, this will be tab-separated table format.
    `,
			flatten
		}),
		"allow-scripts-pending": new Definition("allow-scripts-pending", {
			default: false,
			type: Boolean,
			description: `
      List packages with install scripts that are not yet covered by the
      \`allowScripts\` policy, without modifying \`package.json\`. Only
      meaningful for \`npm approve-scripts\`.
    `,
			flatten
		}),
		"allow-scripts-pin": new Definition("allow-scripts-pin", {
			default: true,
			type: Boolean,
			description: `
      Write pinned (\`pkg@version\`) entries when approving install scripts.
      Set to \`false\` to write name-only entries that allow any version.
      Has no effect on \`npm deny-scripts\`, which always writes name-only
      entries regardless of this setting.
    `,
			flatten
		}),
		"prefer-dedupe": new Definition("prefer-dedupe", {
			default: false,
			type: Boolean,
			description: `
      Prefer to deduplicate packages if possible, rather than
      choosing a newer version of a dependency.
    `,
			flatten
		}),
		"prefer-offline": new Definition("prefer-offline", {
			default: false,
			type: Boolean,
			description: `
      If true, staleness checks for cached data will be bypassed, but missing
      data will be requested from the server. To force full offline mode, use
      \`--offline\`.
    `,
			flatten
		}),
		"prefer-online": new Definition("prefer-online", {
			default: false,
			type: Boolean,
			description: `
      If true, staleness checks for cached data will be forced, making the CLI
      look for updates immediately even for fresh package data.
    `,
			flatten
		}),
		prefix: new Definition("prefix", {
			type: path,
			short: "C",
			default: "",
			defaultDescription: `
      In global mode, the folder where the node executable is installed.
      Otherwise, the nearest parent folder containing either a package.json
      file or a node_modules folder.
    `,
			description: `
      The location to install global items.  If set on the command line, then
      it forces non-global commands to run in the specified folder.
    `
		}),
		preid: new Definition("preid", {
			default: "",
			hint: "prerelease-id",
			type: String,
			description: `
      The "prerelease identifier" to use as a prefix for the "prerelease" part
      of a semver. Like the \`rc\` in \`1.2.0-rc.8\`.
    `,
			flatten
		}),
		production: new Definition("production", {
			default: null,
			type: [null, Boolean],
			deprecated: "Use `--omit=dev` instead.",
			description: "Alias for `--omit=dev`",
			flatten(key, obj, flatOptions) {
				definitions.omit.flatten("omit", obj, flatOptions);
			}
		}),
		progress: new Definition("progress", {
			default: !(ciInfo.isCI || !process.stderr.isTTY || !process.stdout.isTTY || process.env.TERM === "dumb"),
			defaultDescription: `
      \`true\` when not in CI and both stderr and stdout are TTYs and not in a dumb terminal
    `,
			type: Boolean,
			description: `
      When set to \`true\`, npm will display a progress bar during time
      intensive operations, if \`process.stderr\` and \`process.stdout\` are a TTY.

      Set to \`false\` to suppress the progress bar.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.progress = !!obj.progress && !!process.stderr.isTTY && !!process.stdout.isTTY && process.env.TERM !== "dumb";
			}
		}),
		provenance: new Definition("provenance", {
			default: false,
			type: Boolean,
			exclusive: ["provenance-file"],
			description: `
      When publishing from a supported cloud CI/CD system, the package will be
      publicly linked to where it was built and published from.

      When the \`provenance-file\` config is set, it takes precedence and
      automatic provenance generation (including via trusted publishing/OIDC)
      is skipped.
    `,
			flatten
		}),
		"provenance-file": new Definition("provenance-file", {
			default: null,
			type: path,
			hint: "<file>",
			exclusive: ["provenance"],
			description: `
      When publishing, the provenance bundle at the given path will be used.

      This takes precedence over automatic provenance generation in trusted
      publishing flows.
    `,
			flatten
		}),
		proxy: new Definition("proxy", {
			default: null,
			type: [
				null,
				false,
				url
			],
			description: `
      A proxy to use for outgoing http requests. If the \`HTTP_PROXY\` or
      \`http_proxy\` environment variables are set, proxy settings will be
      honored by the underlying \`request\` library.
    `,
			flatten
		}),
		"read-only": new Definition("read-only", {
			default: false,
			type: Boolean,
			description: `
      This is used to mark a token as unable to publish when configuring
      limited access tokens with the \`npm token create\` command.
    `,
			flatten
		}),
		"rebuild-bundle": new Definition("rebuild-bundle", {
			default: true,
			type: Boolean,
			description: `
      Rebuild bundled dependencies after installation.
    `,
			flatten
		}),
		registry: new Definition("registry", {
			default: "https://registry.npmjs.org/",
			type: url,
			description: `
      The base URL of the npm registry.
    `,
			flatten
		}),
		"replace-registry-host": new Definition("replace-registry-host", {
			default: "npmjs",
			hint: "<npmjs|never|always> | hostname | url",
			type: [
				"npmjs",
				"never",
				"always",
				String
			],
			description: `
      Defines behavior for replacing the registry host in a lockfile with the
      configured registry.

      The default behavior is to replace package dist URLs from the default
      registry (https://registry.npmjs.org) to the configured registry. If set to
      "never", then use the registry value. If set to "always", then replace the
      registry host with the configured host every time.

      You may also specify a bare hostname (e.g., "registry.npmjs.org") to only
      replace URLs coming from that host.

      You may also specify a full URL including a path (e.g.,
      "https://old-registry.example.com/npm/path"). In that case, resolved URLs
      whose host and path begin with that prefix will have the entire prefix
      replaced with the configured registry URL (host and path), without
      duplicating path segments.
    `,
			flatten
		}),
		save: new Definition("save", {
			default: true,
			defaultDescription: `\`true\` unless when using \`npm update\` where it
    defaults to \`false\``,
			usage: "-S|--save|--no-save|--save-prod|--save-dev|--save-optional|--save-peer|--save-bundle",
			type: Boolean,
			short: "S",
			description: `
      Save installed packages to a \`package.json\` file as dependencies.

      When used with the \`npm rm\` command, removes the dependency from
      \`package.json\`.

      Will also prevent writing to \`package-lock.json\` if set to \`false\`.
    `,
			flatten
		}),
		"save-bundle": new Definition("save-bundle", {
			default: false,
			type: Boolean,
			short: "B",
			description: `
      If a package would be saved at install time by the use of \`--save\`,
      \`--save-dev\`, or \`--save-optional\`, then also put it in the
      \`bundleDependencies\` list.

      Ignored if \`--save-peer\` is set, since peerDependencies cannot be bundled.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.saveBundle = obj["save-bundle"] && !obj["save-peer"];
			}
		}),
		"save-dev": new Definition("save-dev", {
			default: false,
			type: Boolean,
			short: "D",
			exclusive: [
				"save-optional",
				"save-peer",
				"save-prod"
			],
			description: `
      Save installed packages to a package.json file as \`devDependencies\`.
    `,
			flatten(key, obj, flatOptions) {
				if (!obj[key]) {
					if (flatOptions.saveType === "dev") delete flatOptions.saveType;
					return;
				}
				flatOptions.saveType = "dev";
			}
		}),
		"save-exact": new Definition("save-exact", {
			default: false,
			type: Boolean,
			short: "E",
			description: `
      Dependencies saved to package.json will be configured with an exact
      version rather than using npm's default semver range operator.
    `,
			flatten(key, obj, flatOptions) {
				definitions["save-prefix"].flatten("save-prefix", obj, flatOptions);
			}
		}),
		"save-optional": new Definition("save-optional", {
			default: false,
			type: Boolean,
			short: "O",
			exclusive: [
				"save-dev",
				"save-peer",
				"save-prod"
			],
			description: `
      Save installed packages to a package.json file as
      \`optionalDependencies\`.
    `,
			flatten(key, obj, flatOptions) {
				if (!obj[key]) {
					if (flatOptions.saveType === "optional") delete flatOptions.saveType;
					else if (flatOptions.saveType === "peerOptional") flatOptions.saveType = "peer";
					return;
				}
				if (flatOptions.saveType === "peerOptional") return;
				if (flatOptions.saveType === "peer") flatOptions.saveType = "peerOptional";
				else flatOptions.saveType = "optional";
			}
		}),
		"save-peer": new Definition("save-peer", {
			default: false,
			type: Boolean,
			exclusive: [
				"save-dev",
				"save-optional",
				"save-prod"
			],
			description: `
      Save installed packages to a package.json file as \`peerDependencies\`
    `,
			flatten(key, obj, flatOptions) {
				if (!obj[key]) {
					if (flatOptions.saveType === "peer") delete flatOptions.saveType;
					else if (flatOptions.saveType === "peerOptional") flatOptions.saveType = "optional";
					return;
				}
				if (flatOptions.saveType === "peerOptional") return;
				if (flatOptions.saveType === "optional") flatOptions.saveType = "peerOptional";
				else flatOptions.saveType = "peer";
			}
		}),
		"save-prefix": new Definition("save-prefix", {
			default: "^",
			type: String,
			description: `
      Configure how versions of packages installed to a package.json file via
      \`--save\` or \`--save-dev\` get prefixed.

      For example if a package has version \`1.2.3\`, by default its version is
      set to \`^1.2.3\` which allows minor upgrades for that package, but after
      \`npm config set save-prefix='~'\` it would be set to \`~1.2.3\` which
      only allows patch upgrades.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.savePrefix = obj["save-exact"] ? "" : obj["save-prefix"];
				obj["save-prefix"] = flatOptions.savePrefix;
			}
		}),
		"save-prod": new Definition("save-prod", {
			default: false,
			type: Boolean,
			short: "P",
			exclusive: [
				"save-dev",
				"save-optional",
				"save-peer"
			],
			description: `
      Save installed packages into \`dependencies\` specifically. This is
      useful if a package already exists in \`devDependencies\` or
      \`optionalDependencies\`, but you want to move it to be a non-optional
      production dependency.

      This is the default behavior if \`--save\` is true, and neither
      \`--save-dev\` or \`--save-optional\` are true.
    `,
			flatten(key, obj, flatOptions) {
				if (!obj[key]) {
					if (flatOptions.saveType === "prod") delete flatOptions.saveType;
					return;
				}
				flatOptions.saveType = "prod";
			}
		}),
		"sbom-format": new Definition("sbom-format", {
			default: null,
			type: ["cyclonedx", "spdx"],
			description: `
      SBOM format to use when generating SBOMs.
    `,
			flatten
		}),
		"sbom-type": new Definition("sbom-type", {
			default: "library",
			type: [
				"library",
				"application",
				"framework"
			],
			description: `
      The type of package described by the generated SBOM. For SPDX, this is the
      value for the \`primaryPackagePurpose\` field. For CycloneDX, this is the
      value for the \`type\` field.
    `,
			flatten
		}),
		scope: new Definition("scope", {
			default: "",
			defaultDescription: `
      the scope of the current project, if any, or ""
    `,
			type: String,
			hint: "<@scope>",
			description: `
      Associate an operation with a scope for a scoped registry.

      Useful when logging in to or out of a private registry:

      \`\`\`
      # log in, linking the scope to the custom registry
      npm login --scope=@mycorp --registry=https://registry.mycorp.com

      # log out, removing the link and the auth token
      npm logout --scope=@mycorp
      \`\`\`

      This will cause \`@mycorp\` to be mapped to the registry for future
      installation of packages specified according to the pattern
      \`@mycorp/package\`.

      This will also cause \`npm init\` to create a scoped package.

      \`\`\`
      # accept all defaults, and create a package named "@foo/whatever",
      # instead of just named "whatever"
      npm init --scope=@foo --yes
      \`\`\`
    `,
			flatten(key, obj, flatOptions) {
				const value = obj[key];
				const scope = value && !/^@/.test(value) ? `@${value}` : value;
				flatOptions.scope = scope;
				flatOptions.projectScope = scope;
			}
		}),
		scopes: new Definition("scopes", {
			default: null,
			type: [
				null,
				String,
				Array
			],
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      this limits the token access to specific scopes. Provide
      a scope name (with or without @ prefix).
    `,
			flatten
		}),
		"packages-all": new Definition("packages-all", {
			default: false,
			type: Boolean,
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      grants the token access to all packages instead of limiting to
      specific packages.
    `,
			flatten
		}),
		"packages-and-scopes-permission": new Definition("packages-and-scopes-permission", {
			default: null,
			type: [
				null,
				"read-only",
				"read-write",
				"read-write-stage-only",
				"no-access"
			],
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      sets the permission level for packages and scopes. Options are
      "read-only", "read-write", "read-write-stage-only", or "no-access".
      "read-write-stage-only" grants publish access that stages releases
      instead of publishing them directly.
    `,
			flatten
		}),
		"orgs-permission": new Definition("orgs-permission", {
			default: null,
			type: [
				null,
				"read-only",
				"read-write",
				"no-access"
			],
			description: `
      When creating a Granular Access Token with \`npm token create\`,
      sets the permission level for organizations. Options are
      "read-only", "read-write", or "no-access".
    `,
			flatten
		}),
		password: new Definition("password", {
			default: null,
			type: [null, String],
			description: `
      Password for authentication. Can be provided via command line when
      creating tokens, though it's generally safer to be prompted for it.
    `,
			flatten
		}),
		"token-description": new Definition("token-description", {
			default: null,
			type: [null, String],
			description: `
      Description text for the token when using \`npm token create\`.
    `,
			flatten
		}),
		"script-shell": new Definition("script-shell", {
			default: null,
			defaultDescription: `
      '/bin/sh' on POSIX systems, 'cmd.exe' on Windows
    `,
			type: [null, String],
			description: `
      The shell to use for scripts run with the \`npm exec\`,
      \`npm run\` and \`npm init <package-spec>\` commands.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.scriptShell = obj[key] || void 0;
			}
		}),
		searchexclude: new Definition("searchexclude", {
			default: "",
			type: String,
			description: `
      Space-separated options that limit the results from search.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.search = flatOptions.search || { limit: 20 };
				flatOptions.search.exclude = obj[key].toLowerCase();
			}
		}),
		searchlimit: new Definition("searchlimit", {
			default: 20,
			type: Number,
			description: `
      Number of items to limit search results to. Will not apply at all to
      legacy searches.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.search = flatOptions.search || {};
				flatOptions.search.limit = obj[key];
			}
		}),
		searchopts: new Definition("searchopts", {
			default: "",
			type: String,
			description: `
      Space-separated options that are always passed to search.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.search = flatOptions.search || { limit: 20 };
				flatOptions.search.opts = querystring.parse(obj[key]);
			}
		}),
		searchstaleness: new Definition("searchstaleness", {
			default: 900,
			type: Number,
			description: `
      The age of the cache, in seconds, before another registry request is made
      if using legacy search endpoint.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.search = flatOptions.search || { limit: 20 };
				flatOptions.search.staleness = obj[key];
			}
		}),
		shell: new Definition("shell", {
			default: shell,
			defaultDescription: `
      SHELL environment variable, or "bash" on Posix, or "cmd.exe" on Windows
    `,
			type: String,
			description: `
      The shell to run for the \`npm explore\` command.
    `,
			flatten
		}),
		shrinkwrap: new Definition("shrinkwrap", {
			default: true,
			type: Boolean,
			deprecated: `
      Use the --package-lock setting instead.
    `,
			description: `
      Alias for --package-lock
    `,
			flatten(key, obj, flatOptions) {
				obj["package-lock"] = obj.shrinkwrap;
				definitions["package-lock"].flatten("package-lock", obj, flatOptions);
			}
		}),
		"sign-git-commit": new Definition("sign-git-commit", {
			default: false,
			type: Boolean,
			description: `
      If set to true, then the \`npm version\` command will commit the new
      package version using \`-S\` to add a signature.

      Note that git requires you to have set up GPG keys in your git configs
      for this to work properly.
    `,
			flatten
		}),
		"sign-git-tag": new Definition("sign-git-tag", {
			default: false,
			type: Boolean,
			description: `
      If set to true, then the \`npm version\` command will tag the version
      using \`-s\` to add a signature.

      Note that git requires you to have set up GPG keys in your git configs
      for this to work properly.
    `,
			flatten
		}),
		"strict-peer-deps": new Definition("strict-peer-deps", {
			default: false,
			type: Boolean,
			description: `
      If set to \`true\`, and \`--legacy-peer-deps\` is not set, then _any_
      conflicting \`peerDependencies\` will be treated as an install failure,
      even if npm could reasonably guess the appropriate resolution based on
      non-peer dependency relationships.

      By default, conflicting \`peerDependencies\` deep in the dependency graph
      will be resolved using the nearest non-peer dependency specification,
      even if doing so will result in some packages receiving a peer dependency
      outside the range set in their package's \`peerDependencies\` object.

      When such an override is performed, a warning is printed, explaining the
      conflict and the packages involved.  If \`--strict-peer-deps\` is set,
      then this warning is treated as a failure.
    `,
			flatten
		}),
		"strict-allow-scripts": new Definition("strict-allow-scripts", {
			default: false,
			type: Boolean,
			description: `
      If \`true\`, turn the install-script policy from a warning into a hard
      error: any dependency with install scripts not covered by
      \`allowScripts\` will fail the install instead of running with a
      notice.

      Dependencies explicitly denied with \`false\` in \`allowScripts\` are
      always silently skipped; this setting only affects unreviewed entries.
      \`--ignore-scripts\` and \`--dangerously-allow-all-scripts\` both
      override this setting.

      Optional dependencies that cannot be installed on the current platform
      or engine (a non-matching \`os\`, \`cpu\`, or \`libc\`) are not flagged,
      because their install scripts never run.

      Installation checks skip unused entries with no package parent or
      incoming links. Local link targets that installation can still rebuild
      remain subject to this check. \`npm rebuild\` and \`npm install-scripts ls\`
      still check unused packages on disk.
    `,
			flatten
		}),
		"strict-ssl": new Definition("strict-ssl", {
			default: true,
			type: Boolean,
			description: `
      Whether or not to do SSL key validation when making requests to the
      registry via https.

      See also the \`ca\` config.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.strictSSL = obj[key];
			}
		}),
		tag: new Definition("tag", {
			default: "latest",
			type: String,
			description: `
      If you ask npm to install a package and don't tell it a specific version,
      then it will install the specified tag.

      It is the tag added to the package@version specified in the
      \`npm dist-tag add\` command, if no explicit tag is given.

      When used by the \`npm diff\` command, this is the tag used to fetch the
      tarball that will be compared with the local files by default.

      If used in the \`npm publish\` command, this is the tag that will be
      added to the package submitted to the registry.
    `,
			flatten(key, obj, flatOptions) {
				flatOptions.defaultTag = obj[key];
			}
		}),
		"tag-version-prefix": new Definition("tag-version-prefix", {
			default: "v",
			type: String,
			description: `
      If set, alters the prefix used when tagging a new version when performing
      a version increment using  \`npm version\`. To remove the prefix
      altogether, set it to the empty string: \`""\`.

      Because other tools may rely on the convention that npm version tags look
      like \`v1.0.0\`, _only use this property if it is absolutely necessary_.
      In particular, use care when overriding this setting for public packages.
    `,
			flatten
		}),
		timing: new Definition("timing", {
			default: false,
			type: Boolean,
			description: `
      If true, writes timing information to a process specific json file in
      the cache or \`logs-dir\`. The file name ends with \`-timing.json\`.

      You can quickly view it with this [json](https://npm.im/json) command
      line: \`cat ~/.npm/_logs/*-timing.json | npm exec -- json -g\`.

      Timing information will also be reported in the terminal. To suppress this
      while still writing the timing file, use \`--silent\`.
    `
		}),
		umask: new Definition("umask", {
			default: 0,
			type: Umask,
			description: `
      The "umask" value to use when setting the file creation mode on files and
      folders.

      Folders and executables are given a mode which is \`0o777\` masked
      against this value.  Other files are given a mode which is \`0o666\`
      masked against this value.

      Note that the underlying system will _also_ apply its own umask value to
      files and folders that are created, and npm does not circumvent this, but
      rather adds the \`--umask\` config to it.

      Thus, the effective default umask value on most POSIX systems is 0o22,
      meaning that folders and executables are created with a mode of 0o755 and
      other files are created with a mode of 0o644.
    `,
			flatten
		}),
		unicode: new Definition("unicode", {
			default: unicode,
			defaultDescription: `
      false on windows, true on mac/unix systems with a unicode locale, as
      defined by the \`LC_ALL\`, \`LC_CTYPE\`, or \`LANG\` environment variables.
    `,
			type: Boolean,
			description: `
      When set to true, npm uses unicode characters in the tree output.  When
      false, it uses ascii characters instead of unicode glyphs.
    `,
			flatten
		}),
		"update-notifier": new Definition("update-notifier", {
			default: true,
			type: Boolean,
			description: `
      Set to false to suppress the update notification when using an older
      version of npm than the latest.
    `
		}),
		usage: new Definition("usage", {
			default: false,
			type: Boolean,
			short: [
				"?",
				"H",
				"h"
			],
			description: `
      Show short usage output about the command specified.
    `
		}),
		"user-agent": new Definition("user-agent", {
			default: "npm/{npm-version} node/{node-version} {platform} {arch} workspaces/{workspaces} {ci}",
			type: String,
			description: `
      Sets the User-Agent request header.  The following fields are replaced
      with their actual counterparts:

      * \`{npm-version}\` - The npm version in use
      * \`{node-version}\` - The Node.js version in use
      * \`{platform}\` - The value of \`process.platform\`
      * \`{arch}\` - The value of \`process.arch\`
      * \`{workspaces}\` - Set to \`true\` if the \`workspaces\` or \`workspace\`
        options are set.
      * \`{ci}\` - The value of the \`ci-name\` config, if set, prefixed with
        \`ci/\`, or an empty string if \`ci-name\` is empty.
    `,
			flatten(key, obj, flatOptions) {
				const value = obj[key];
				const ciName = ciInfo.name?.toLowerCase().split(" ").join("-") || null;
				let subCiName = null;
				if (ciInfo.GITHUB_ACTIONS) {
					const serverUrl = (process.env.GITHUB_SERVER_URL || "").trim();
					const runnerEnv = (process.env.RUNNER_ENVIRONMENT || "").trim();
					let serverHost = "";
					try {
						serverHost = new URL(serverUrl).hostname.toLowerCase();
					} catch {
						serverHost = "";
					}
					if (serverHost === "github.com") {
						if (runnerEnv === "github-hosted") subCiName = "dotcom-hosted";
						else if (runnerEnv === "self-hosted") subCiName = "dotcom-selfhosted";
						else subCiName = "dotcom";
					} else if (serverHost === "ghe.com" || serverHost.endsWith(".ghe.com")) subCiName = "ghecom";
					else if (serverHost) subCiName = "ghes";
				}
				const ci = ciName ? `ci/${ciName}${subCiName ? `/${subCiName}` : ""}` : "";
				let inWorkspaces = false;
				if (obj.workspaces || obj.workspace && obj.workspace.length) inWorkspaces = true;
				flatOptions.userAgent = value.replace(/\{node-version\}/gi, process.version).replace(/\{npm-version\}/gi, obj["npm-version"]).replace(/\{platform\}/gi, process.platform).replace(/\{arch\}/gi, process.arch).replace(/\{workspaces\}/gi, inWorkspaces).replace(/\{ci\}/gi, ci).trim();
				process.env.npm_config_user_agent = flatOptions.userAgent;
			}
		}),
		userconfig: new Definition("userconfig", {
			default: "~/.npmrc",
			type: path,
			description: `
      The location of user-level configuration settings.

      This may be overridden by the \`npm_config_userconfig\` environment
      variable or the \`--userconfig\` command line option, but may _not_
      be overridden by settings in the \`globalconfig\` file.
    `
		}),
		version: new Definition("version", {
			default: false,
			type: Boolean,
			short: "v",
			description: `
      If true, output the npm version and exit successfully.

      Only relevant when specified explicitly on the command line.
    `
		}),
		versions: new Definition("versions", {
			default: false,
			type: Boolean,
			description: `
      If true, output the npm version as well as node's \`process.versions\`
      map and the version in the current working directory's \`package.json\`
      file if one exists, and exit successfully.

      Only relevant when specified explicitly on the command line.
    `
		}),
		viewer: new Definition("viewer", {
			default: isWindows ? "browser" : "man",
			defaultDescription: `
      "man" on Posix, "browser" on Windows
    `,
			type: String,
			description: `
      The program to use to view help content.

      Set to \`"browser"\` to view html help content in the default web browser.
    `
		}),
		which: new Definition("which", {
			default: null,
			hint: "<fundingSourceNumber>",
			type: [null, Number],
			description: `
      If there are multiple funding sources, which 1-indexed source URL to open.
    `
		}),
		workspace: new Definition("workspace", {
			default: [],
			type: [String, Array],
			hint: "<workspace-name>",
			short: "w",
			envExport: false,
			description: `
      Enable running a command in the context of the configured workspaces of the
      current project while filtering by running only the workspaces defined by
      this configuration option.

      Valid values for the \`workspace\` config are either:

      * Workspace names
      * Path to a workspace directory
      * Path to a parent workspace directory (will result in selecting all
        workspaces within that folder)

      When set for the \`npm init\` command, this may be set to the folder of
      a workspace which does not yet exist, to create the folder and set it
      up as a brand new workspace within the project.
    `,
			flatten: (key, obj, flatOptions) => {
				definitions["user-agent"].flatten("user-agent", obj, flatOptions);
			}
		}),
		workspaces: new Definition("workspaces", {
			default: null,
			type: [null, Boolean],
			envExport: false,
			description: `
      Set to true to run the command in the context of **all** configured
      workspaces.

      Explicitly setting this to false will cause commands like \`install\` to
      ignore workspaces altogether.
      When not set explicitly:

      - Commands that operate on the \`node_modules\` tree (install, update,
        etc.) will link workspaces into the \`node_modules\` folder.
      - Commands that do other things (test, exec, publish, etc.) will operate
        on the root project, _unless_ one or more workspaces are specified in
        the \`workspace\` config.
    `,
			flatten: (key, obj, flatOptions) => {
				definitions["user-agent"].flatten("user-agent", obj, flatOptions);
				flatOptions.workspacesEnabled = obj[key] !== false;
			}
		}),
		"workspaces-update": new Definition("workspaces-update", {
			default: true,
			type: Boolean,
			description: `
      If set to true, the npm cli will run an update after operations that may
      possibly change the workspaces installed to the \`node_modules\` folder.
    `,
			flatten
		}),
		yes: new Definition("yes", {
			default: null,
			type: [null, Boolean],
			short: "y",
			description: `
      Automatically answer "yes" to any prompts that npm might print on
      the command line.
    `
		})
	};
	module.exports = definitions;
}));
// ../../node_modules/.pnpm/@npmcli+config@10.14.1/node_modules/@npmcli/config/lib/definitions/index.js
var require_definitions = /* @__PURE__ */ require_rolldown_runtime.__commonJSMin(((exports, module) => {
	const definitions = require_definitions$1();
	const flatten = (obj, flat = {}) => {
		for (const [key, val] of Object.entries(obj)) {
			const def = definitions[key];
			if (def && def.flatten) def.flatten(key, obj, flat);
			else if (/@.*:registry$/i.test(key) || /^\/\//.test(key)) flat[key] = val;
		}
		return flat;
	};
	const definitionProps = Object.entries(definitions).reduce((acc, [key, { short = [], default: d }]) => {
		for (const s of [].concat(short)) acc.shorthands[s] = [`--${key}`];
		acc.defaults[key] = d;
		return acc;
	}, {
		shorthands: {},
		defaults: {}
	});
	const shorthands = {
		"enjoy-by": ["--before"],
		d: ["--loglevel", "info"],
		dd: ["--loglevel", "verbose"],
		ddd: ["--loglevel", "silly"],
		quiet: ["--loglevel", "warn"],
		q: ["--loglevel", "warn"],
		s: ["--loglevel", "silent"],
		silent: ["--loglevel", "silent"],
		verbose: ["--loglevel", "verbose"],
		desc: ["--description"],
		help: ["--usage"],
		local: ["--no-global"],
		n: ["--no-yes"],
		no: ["--no-yes"],
		porcelain: ["--parseable"],
		readonly: ["--read-only"],
		reg: ["--registry"],
		iwr: ["--include-workspace-root"],
		ws: ["--workspaces"],
		...definitionProps.shorthands
	};
	module.exports = {
		defaults: definitionProps.defaults,
		definitions,
		flatten,
		nerfDarts: [
			"_auth",
			"_authToken",
			"_password",
			"certfile",
			"email",
			"keyfile",
			"username"
		],
		proxyEnv: [
			"http_proxy",
			"https_proxy",
			"proxy",
			"no_proxy"
		],
		shorthands
	};
}));
// src/install/config.ts
var import_lib = /* @__PURE__ */ require_rolldown_runtime.__toESM(require_lib(), 1);
var import_definitions = /* @__PURE__ */ require_rolldown_runtime.__toESM(require_definitions(), 1);
const DROPPED = /* @__PURE__ */ new Set(["NODE_OPTIONS", "NODE_EXTRA_CA_CERTS"]);
/** Proxy settings reach the transport only from the user and global npm config (spec DL-2), never the env. */
const PROXY_VARS = /^(https?_proxy|all_proxy|no_proxy|proxy)$/i;
/** The env without anything that would steer npm or Node: `npm_config_*`, proxies, `NODE_OPTIONS`, `NODE_EXTRA_CA_CERTS`. */
function sanitizeEnv(env) {
	const clean = {};
	for (const [key, value] of Object.entries(env)) {
		if (/^npm_config_/i.test(key) || DROPPED.has(key.toUpperCase()) || PROXY_VARS.test(key)) continue;
		clean[key] = value;
	}
	return clean;
}
function optionalString(value) {
	const text = Array.isArray(value) ? value.map(String).filter((item) => item !== "").join(",") : value;
	return typeof text === "string" && text !== "" ? text : null;
}
/**
* Loads npm's config the way npm does, minus the project: `cwd` is an empty dir under the home,
* the env is sanitized and nothing is printed. Credentials come only from `getCredentialsByURI`.
*/
async function loadNpmConfig(own, env, cwd, nodePath = process.execPath) {
	const { definitions, shorthands, flatten, nerfDarts } = import_definitions.default;
	const config = new import_lib.default({
		definitions,
		shorthands,
		flatten,
		nerfDarts,
		npmPath: own.root,
		argv: [
			nodePath,
			own.cliPath,
			"--location=global"
		],
		execPath: nodePath,
		env: { ...sanitizeEnv(env) },
		cwd,
		excludeNpmCwd: true
	});
	await config.load();
	const registry = String(config.get("registry"));
	const ca = config.get("ca");
	return {
		registry,
		userconfig: String(config.get("userconfig")),
		globalconfig: String(config.get("globalconfig")),
		cache: String(config.get("cache")),
		credentials: config.getCredentialsByURI(registry),
		httpsProxy: optionalString(config.get("https-proxy")),
		proxy: optionalString(config.get("proxy")),
		noproxy: optionalString(config.get("noproxy")),
		ca: Array.isArray(ca) ? ca.map(String) : typeof ca === "string" ? [ca] : null,
		cafile: optionalString(config.get("cafile")),
		strictSsl: config.get("strict-ssl") !== false
	};
}
// src/install/fetch.ts
const MIN_TRANSPORT = "8.0.0";
const MAX_OUTPUT = 268435456;
/** Whether Node's own npm can serve as the transport (spec DL-1). */
function transportUsable(own) {
	return own !== null && import_semver.default.gte(own.version, MIN_TRANSPORT);
}
/** A fresh private working dir under `state/tmp/`, never the shared system temp dir (spec DL-2). */
function newWorkDir(tmpRoot) {
	(0, node_fs.mkdirSync)(tmpRoot, {
		recursive: true,
		mode: 448
	});
	return (0, node_fs.mkdtempSync)((0, node_path.join)(tmpRoot, "work-"));
}
/**
* Runs Node's own npm as the download transport, isolated from the project (spec DL-1, DL-2).
* Every call runs in its own empty working dir, with that dir as the prefix and the user and global config named explicitly.
*/
var Transport = class {
	#own;
	#config;
	#env;
	#tmpRoot;
	#nodePath;
	constructor(own, config, env, tmpRoot, nodePath = process.execPath) {
		this.#own = own;
		this.#config = config;
		this.#env = sanitizeEnv(env);
		this.#tmpRoot = tmpRoot;
		this.#nodePath = nodePath;
	}
	/** Versions of npm matching `range`, newest last as npm lists them; an unmatched range is an empty list. */
	view(range) {
		return this.viewPackage("npm", range);
	}
	/** The same for any package, used by self-update for its own package. */
	async viewPackage(name, range) {
		const output = await this.#run([
			"view",
			`${name}@${range}`,
			"version",
			"engines",
			"dist"
		], true);
		if (output === null) return [];
		return asList(output).flatMap((item) => {
			const version = readString(item, "version");
			const dist = readObject(item, "dist");
			const integrity = dist === null ? null : readString(dist, "integrity");
			const tarball = dist === null ? null : readString(dist, "tarball");
			if (version === null || integrity === null || tarball === null) return [];
			const engines = readObject(item, "engines");
			const signatures = (dist === null ? null : dist["signatures"]) ?? [];
			const attestations = dist === null ? null : readObject(dist, "attestations");
			return [{
				version,
				enginesNode: engines === null ? null : readString(engines, "node"),
				integrity,
				tarball,
				signatures: Array.isArray(signatures) ? signatures.filter(isSignature) : [],
				attestationsUrl: attestations === null ? null : readString(attestations, "url")
			}];
		});
	}
	/** Publication time per version, used only to judge signatures by expired keys. */
	async times() {
		const output = await this.#run([
			"view",
			"npm",
			"time"
		], true);
		const map = output === null ? null : asList(output)[0] ?? null;
		const times = {};
		if (map !== null && typeof map === "object") {
			for (const [version, time] of Object.entries(map)) if (typeof time === "string") times[version] = time;
		}
		return times;
	}
	/** Downloads one npm version's tarball into `dest` through `npm pack`. */
	pack(version, dest) {
		return this.packPackage("npm", version, dest);
	}
	async packPackage(name, version, dest) {
		const item = asList(await this.#run([
			"pack",
			`${name}@${version}`,
			`--pack-destination=${dest}`
		], false)).flatMap((item) => readString(item, "filename") === null ? asList(Object.values(item)) : [item]).find((candidate) => readString(candidate, "filename") !== null) ?? null;
		const filename = item === null ? null : readString(item, "filename");
		const integrity = item === null ? null : readString(item, "integrity");
		if (filename === null || integrity === null) throw this.#failure(`npm pack returned no tarball for ${name}@${version}`);
		return {
			file: (0, node_path.join)(dest, filename),
			integrity
		};
	}
	#failure(detail) {
		return new require_messages.NpmVmError("M-TRANSPORT", require_messages.EXIT.transport, require_messages.transportMessage(this.#own.version, detail));
	}
	/** Runs npm with the isolation flags; returns parsed JSON, or null for a 404 when `missingIsEmpty`. */
	async #run(args, missingIsEmpty) {
		const cwd = newWorkDir(this.#tmpRoot);
		const argv = [
			this.#own.cliPath,
			...args,
			"--json",
			"--ignore-scripts",
			"--loglevel=error",
			"--replace-registry-host=always",
			...proxyFlags(this.#config),
			"--fetch-retry-mintimeout=1000",
			"--fetch-retry-maxtimeout=10000",
			`--prefix=${cwd}`,
			`--cache=${this.#config.cache}`,
			`--userconfig=${this.#config.userconfig}`,
			`--globalconfig=${this.#config.globalconfig}`
		];
		try {
			const { stdout: output } = await new Promise((resolve, reject) => {
				(0, node_child_process.execFile)(this.#nodePath, argv, {
					cwd,
					env: this.#env,
					maxBuffer: MAX_OUTPUT,
					timeout: 3e5,
					windowsHide: true
				}, (error, stdout, stderr) => {
					if (error === null) {
						resolve({ stdout });
						return;
					}
					reject(Object.assign(error, {
						stdout,
						stderr
					}));
				});
			});
			return parseJson(output);
		} catch (error) {
			const stderr = String(error.stderr ?? "");
			if (missingIsEmpty && /\bE404\b/.test(stderr)) return null;
			const line = (stderr.split("\n").find((text) => /^npm (ERR!|error)/.test(text)) ?? error.message).replace(/^npm (ERR!|error) /, "").trim();
			const redacted = require_messages.redactUrls(line);
			if (/\bEINTEGRITY\b/.test(stderr)) throw new require_messages.NpmVmError("M-INTEGRITY", require_messages.EXIT.verification, require_messages.integrityMessage("the registry integrity", "other bytes", redacted));
			throw this.#failure(redacted);
		} finally {
			(0, node_fs.rmSync)(cwd, {
				recursive: true,
				force: true
			});
		}
	}
};
/** Proxy settings as flags, since the env the transport sees carries none (spec DL-2). */
function proxyFlags(config) {
	const flags = [];
	if (config.httpsProxy !== null) flags.push(`--https-proxy=${config.httpsProxy}`);
	if (config.proxy !== null) flags.push(`--proxy=${config.proxy}`);
	if (config.noproxy !== null) flags.push(`--noproxy=${config.noproxy}`);
	return flags;
}
function parseJson(text) {
	const trimmed = text.trim();
	if (trimmed === "") return null;
	return JSON.parse(trimmed);
}
function asList(value) {
	return (Array.isArray(value) ? value : [value]).filter((item) => typeof item === "object" && item !== null);
}
function readString(record, key) {
	const value = record[key];
	return typeof value === "string" ? value : null;
}
function readObject(record, key) {
	const value = record[key];
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;
}
function isSignature(value) {
	return typeof value === "object" && value !== null && typeof value.keyid === "string" && typeof value.sig === "string";
}
// src/install/keys.ts
const REGISTRY_KEYS = [{
	keyid: "SHA256:jl3bwswu80PjjokCgh0o2w5c2U4LhQAE57gj9cz1kzA",
	key: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE1Olb3zMAFFxXKHiIkQO5cJ3Yhl5i6UPp+IhuteBJbuHcA5UogKo0EWtlWwW6KSaKoTNEYL7JlCQiVnkhBktUgg==",
	expires: "2025-01-29T00:00:00.000Z"
}, {
	keyid: "SHA256:DhQ8wR5APBvFHLF/+Tc+AYvPOdTpcIDqOhxsBHRwC7U",
	key: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEY6Ya7W++7aUPzvMTrezH6Ycx3c+HOKYCcNGybJZSCJq/fd7Qa8uuAKtdIkUQtQiEKERhAmE5lMMJhP8OkDOa2g==",
	expires: null
}];
const EXTRA_KEYS_FILE = "keys.json";
/**
* Keys added beside the built-in ones from `<home>/state/keys.json`, for registries that sign with their own keys.
* Anything able to write there could replace the runtime itself, so this adds no trust the home does not already hold.
*/
function loadKeyring(stateDir) {
	let extra;
	try {
		extra = JSON.parse((0, node_fs.readFileSync)((0, node_path.join)(stateDir, EXTRA_KEYS_FILE), "utf8"));
	} catch {
		return [...REGISTRY_KEYS];
	}
	const keys = Array.isArray(extra) ? extra : [];
	return [...REGISTRY_KEYS, ...keys.filter((key) => typeof key === "object" && key !== null && typeof key.keyid === "string" && typeof key.key === "string" && (key.expires === null || typeof key.expires === "string"))];
}
// src/install/index.ts
var install_exports = /* @__PURE__ */ require_rolldown_runtime.__exportAll({
	createContext: () => createContext,
	createInstaller: () => createInstaller
});
function createContext(env = process.env, home, node = {
	execPath: process.execPath,
	version: process.version
}) {
	const dirs = require_home.resolveDirs(env, home);
	return {
		dirs,
		own: findOwnNpm(node.execPath),
		env,
		nodeVersion: node.version,
		nodePath: node.execPath,
		keys: loadKeyring(dirs.state)
	};
}
function toCandidate(version) {
	return {
		version: version.version,
		enginesNode: version.enginesNode,
		integrity: version.integrity,
		entryPath: null,
		signatures: version.signatures
	};
}
/** Lazily loads the npm config and builds the transport once per process. */
var TransportFactory = class {
	#context;
	#ready = null;
	constructor(context) {
		this.#context = context;
	}
	get() {
		this.#ready ??= this.#create();
		return this.#ready;
	}
	async #create() {
		const { own, env, dirs } = this.#context;
		const found = own?.version ?? null;
		if (!transportUsable(own)) throw new require_messages.NpmVmError("M-TRANSPORT", require_messages.EXIT.transport, require_messages.transportMessage(found, "too old or missing"));
		const cwd = newWorkDir(dirs.tmp);
		try {
			const config = await loadNpmConfig(own, env, cwd, this.#context.nodePath);
			return {
				transport: new Transport(own, config, env, dirs.tmp, this.#context.nodePath),
				config
			};
		} finally {
			(0, node_fs.rmSync)(cwd, {
				recursive: true,
				force: true
			});
		}
	}
};
function createInstaller(context) {
	const factory = new TransportFactory(context);
	async function registryVersions(specs) {
		const { transport } = await factory.get();
		const byVersion = /* @__PURE__ */ new Map();
		for (const spec of specs) for (const version of await transport.view(spec.exact ?? spec.range)) byVersion.set(version.version, version);
		return [...byVersion.values()];
	}
	async function installTarball(selection, source, onPacked) {
		const { candidate } = selection;
		const owner = require_lease.ownerRecord(context.dirs.machine.id);
		if (source.published.version !== candidate.version || source.published.integrity !== candidate.integrity) throw new require_messages.NpmVmError("M-INTEGRITY", require_messages.EXIT.verification, require_messages.integrityMessage(candidate.integrity, source.published.integrity, `the registry no longer serves npm ${candidate.version} with this integrity`));
		const digests = await fileDigests(source.file);
		checkIntegrity(digests, candidate.integrity, selection.hashes);
		const keyid = await verifySignatures({
			name: "npm",
			version: candidate.version,
			integrity: candidate.integrity,
			signatures: source.published.signatures,
			publishedAt: source.publishedAt,
			keys: context.keys,
			registry: source.registry,
			pinned: selection.hashes.length > 0
		});
		if (onPacked !== void 0) await onPacked(source, digests);
		const work = newWorkDir(stagingDir(context.dirs.cache));
		try {
			const extracted = (0, node_path.join)(work, "package");
			(0, node_fs.mkdirSync)(extracted, { mode: 448 });
			await safeExtract(source.file, extracted);
			checkExtracted(extracted, candidate, context.nodeVersion);
			writeVerified(extracted, {
				version: candidate.version,
				integrity: candidate.integrity,
				keyid,
				sha256: digests.sha256hex,
				sha224: digests.sha224hex,
				verifiedAt: (/* @__PURE__ */ new Date()).toISOString()
			});
			const canonical = canonicalEntry(context.dirs.cache, candidate.version, candidate.integrity);
			(0, node_fs.mkdirSync)((0, node_path.join)(canonical, ".."), {
				recursive: true,
				mode: 448
			});
			const published = publishEntry(extracted, canonical, candidate.integrity, owner);
			touchUsed(published.entryPath);
			return published;
		} finally {
			(0, node_fs.rmSync)(work, {
				recursive: true,
				force: true
			});
		}
	}
	return {
		nodeVersion: context.nodeVersion,
		ownNpm: () => context.own,
		cached: async () => listEntries(context.dirs.cache, context.keys),
		registry: async (specs) => (await registryVersions(specs)).map(toCandidate),
		entryPathFor: (candidate) => canonicalEntry(context.dirs.cache, candidate.version, candidate.integrity),
		async registryIdentity() {
			const { config } = await factory.get();
			return (0, node_crypto.createHash)("sha256").update(config.registry).digest("hex").slice(0, 12);
		},
		installTarball: (selection, source) => installTarball(selection, source),
		async ensure(selection, options = {}) {
			const { candidate } = selection;
			const owner = require_lease.ownerRecord(context.dirs.machine.id);
			if (candidate.entryPath !== null && validateEntry(candidate.entryPath, candidate.integrity)) {
				const lease = await require_lease.acquireShared(candidate.entryPath, owner);
				if (lease !== null && validateEntry(candidate.entryPath, candidate.integrity)) {
					touchUsed(candidate.entryPath);
					return {
						entryPath: candidate.entryPath,
						lease
					};
				}
				lease?.release();
			}
			if (options.offline ?? (context.env["NPM_VM_OFFLINE"] ?? "") !== "") throw new require_messages.NpmVmError("M-NOMATCH", require_messages.EXIT.resolution, `npm ${candidate.version} is not usable from the cache and NPM_VM_OFFLINE forbids the registry.`);
			const { transport, config } = await factory.get();
			const published = (await transport.view(candidate.version)).find((item) => item.version === candidate.version);
			if (published === void 0) throw new require_messages.NpmVmError("M-INTEGRITY", require_messages.EXIT.verification, require_messages.integrityMessage(candidate.integrity, "nothing", `the registry no longer serves npm ${candidate.version}`));
			const work = newWorkDir(context.dirs.tmp);
			try {
				return await installTarball(selection, {
					file: (await transport.pack(candidate.version, work)).file,
					published,
					publishedAt: async () => (await transport.times())[candidate.version] ?? null,
					registry: config.registry
				}, options.onPacked);
			} finally {
				(0, node_fs.rmSync)(work, {
					recursive: true,
					force: true
				});
			}
		}
	};
}
/** The extracted manifest is authoritative for name, version and engines (spec SEC-5). */
function checkExtracted(dir, candidate, nodeVersion) {
	let pkg;
	try {
		pkg = JSON.parse((0, node_fs.readFileSync)((0, node_path.join)(dir, "package.json"), "utf8"));
	} catch (error) {
		throw new require_messages.NpmVmError("M-INTEGRITY", require_messages.EXIT.verification, require_messages.integrityMessage("npm package.json", "unreadable", error.message));
	}
	if (pkg["name"] !== "npm" || pkg["version"] !== candidate.version) throw new require_messages.NpmVmError("M-INTEGRITY", require_messages.EXIT.verification, require_messages.integrityMessage(`npm@${candidate.version}`, `${String(pkg["name"])}@${String(pkg["version"])}`, "the tarball holds a different package"));
	const engines = pkg["engines"];
	const node = typeof engines === "object" && engines !== null ? engines["node"] : void 0;
	if (typeof node === "string" && !import_semver.default.satisfies(nodeVersion, node, { includePrerelease: true })) throw new require_messages.NpmVmError("M-ENGINE", require_messages.EXIT.resolution, require_messages.engineMessage(candidate.version, node, nodeVersion));
}
Object.defineProperty(exports, "SpecError", {
	enumerable: true,
	get: function() {
		return SpecError;
	}
});
Object.defineProperty(exports, "Transport", {
	enumerable: true,
	get: function() {
		return Transport;
	}
});
Object.defineProperty(exports, "createContext", {
	enumerable: true,
	get: function() {
		return createContext;
	}
});
Object.defineProperty(exports, "createInstaller", {
	enumerable: true,
	get: function() {
		return createInstaller;
	}
});
Object.defineProperty(exports, "fileDigests", {
	enumerable: true,
	get: function() {
		return fileDigests;
	}
});
Object.defineProperty(exports, "findOwnNpm", {
	enumerable: true,
	get: function() {
		return findOwnNpm;
	}
});
Object.defineProperty(exports, "install_exports", {
	enumerable: true,
	get: function() {
		return install_exports;
	}
});
Object.defineProperty(exports, "lastUsed", {
	enumerable: true,
	get: function() {
		return lastUsed;
	}
});
Object.defineProperty(exports, "listEntries", {
	enumerable: true,
	get: function() {
		return listEntries;
	}
});
Object.defineProperty(exports, "loadKeyring", {
	enumerable: true,
	get: function() {
		return loadKeyring;
	}
});
Object.defineProperty(exports, "loadNpmConfig", {
	enumerable: true,
	get: function() {
		return loadNpmConfig;
	}
});
Object.defineProperty(exports, "newWorkDir", {
	enumerable: true,
	get: function() {
		return newWorkDir;
	}
});
Object.defineProperty(exports, "ownNpmSatisfies", {
	enumerable: true,
	get: function() {
		return ownNpmSatisfies;
	}
});
Object.defineProperty(exports, "parseSpecs", {
	enumerable: true,
	get: function() {
		return parseSpecs;
	}
});
Object.defineProperty(exports, "parseVersionSpec", {
	enumerable: true,
	get: function() {
		return parseVersionSpec;
	}
});
Object.defineProperty(exports, "pruneCache", {
	enumerable: true,
	get: function() {
		return pruneCache;
	}
});
Object.defineProperty(exports, "readVerified", {
	enumerable: true,
	get: function() {
		return readVerified;
	}
});
Object.defineProperty(exports, "safeExtract", {
	enumerable: true,
	get: function() {
		return safeExtract;
	}
});
Object.defineProperty(exports, "selectCandidate", {
	enumerable: true,
	get: function() {
		return selectCandidate;
	}
});
Object.defineProperty(exports, "stagingDir", {
	enumerable: true,
	get: function() {
		return stagingDir;
	}
});
Object.defineProperty(exports, "transportUsable", {
	enumerable: true,
	get: function() {
		return transportUsable;
	}
});
Object.defineProperty(exports, "verifySignatures", {
	enumerable: true,
	get: function() {
		return verifySignatures;
	}
});
