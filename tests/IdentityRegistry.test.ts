import { describe, it, expect, beforeEach } from "vitest";
import { buffCV, stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_HASH = 101;
const ERR_INVALID_NAME = 102;
const ERR_INVALID_DOB = 103;
const ERR_INVALID_BIOMETRIC = 104;
const ERR_INVALID_LOCATION = 105;
const ERR_ID_ALREADY_EXISTS = 106;
const ERR_ID_NOT_FOUND = 107;
const ERR_INVALID_ID_TYPE = 115;
const ERR_INVALID_EXPIRY = 111;
const ERR_INVALID_VERIFIER = 116;
const ERR_INVALID_PROOF = 117;
const ERR_INVALID_CATEGORY = 118;
const ERR_INVALID_LEVEL = 119;
const ERR_INVALID_ISSUER = 120;
const ERR_MAX_IDS_EXCEEDED = 114;
const ERR_INVALID_UPDATE_PARAM = 113;
const ERR_AUTHORITY_NOT_VERIFIED = 109;
const ERR_INVALID_STATUS = 110;

interface Identity {
  hash: Uint8Array;
  name: string;
  dob: number;
  biometricHash: Uint8Array;
  location: string;
  timestamp: number;
  owner: string;
  idType: string;
  expiry: number;
  status: boolean;
  verifier: string;
  proof: Uint8Array;
  category: string;
  level: number;
  issuer: string;
}

interface IdentityUpdate {
  updateName: string;
  updateLocation: string;
  updateTimestamp: number;
  updater: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class IdentityRegistryMock {
  state: {
    nextIdId: number;
    maxIds: number;
    registrationFee: number;
    authorityContract: string | null;
    identities: Map<number, Identity>;
    identityUpdates: Map<number, IdentityUpdate>;
    identitiesByHash: Map<string, number>;
  } = {
    nextIdId: 0,
    maxIds: 1000000,
    registrationFee: 500,
    authorityContract: null,
    identities: new Map(),
    identityUpdates: new Map(),
    identitiesByHash: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextIdId: 0,
      maxIds: 1000000,
      registrationFee: 500,
      authorityContract: null,
      identities: new Map(),
      identityUpdates: new Map(),
      identitiesByHash: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.stxTransfers = [];
  }

  isVerifiedAuthority(principal: string): Result<boolean> {
    return { ok: true, value: this.authorities.has(principal) };
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setRegistrationFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.registrationFee = newFee;
    return { ok: true, value: true };
  }

  registerIdentity(
    hash: Uint8Array,
    name: string,
    dob: number,
    biometricHash: Uint8Array,
    location: string,
    idType: string,
    expiry: number,
    verifier: string,
    proof: Uint8Array,
    category: string,
    level: number,
    issuer: string
  ): Result<number> {
    if (this.state.nextIdId >= this.state.maxIds) return { ok: false, value: ERR_MAX_IDS_EXCEEDED };
    if (hash.length !== 32) return { ok: false, value: ERR_INVALID_HASH };
    if (!name || name.length > 100) return { ok: false, value: ERR_INVALID_NAME };
    if (dob <= 0) return { ok: false, value: ERR_INVALID_DOB };
    if (biometricHash.length !== 32) return { ok: false, value: ERR_INVALID_BIOMETRIC };
    if (!location || location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (!["refugee", "displaced", "asylum"].includes(idType)) return { ok: false, value: ERR_INVALID_ID_TYPE };
    if (expiry <= this.blockHeight) return { ok: false, value: ERR_INVALID_EXPIRY };
    if (verifier === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_VERIFIER };
    if (proof.length !== 64) return { ok: false, value: ERR_INVALID_PROOF };
    if (!["high-risk", "standard", "temporary"].includes(category)) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (level > 5) return { ok: false, value: ERR_INVALID_LEVEL };
    if (issuer === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_ISSUER };
    if (!this.isVerifiedAuthority(this.caller).value) return { ok: false, value: ERR_NOT_AUTHORIZED };
    const hashKey = hash.toString();
    if (this.state.identitiesByHash.has(hashKey)) return { ok: false, value: ERR_ID_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_VERIFIED };
    this.stxTransfers.push({ amount: this.state.registrationFee, from: this.caller, to: this.state.authorityContract });
    const id = this.state.nextIdId;
    const identity: Identity = {
      hash,
      name,
      dob,
      biometricHash,
      location,
      timestamp: this.blockHeight,
      owner: this.caller,
      idType,
      expiry,
      status: true,
      verifier,
      proof,
      category,
      level,
      issuer,
    };
    this.state.identities.set(id, identity);
    this.state.identitiesByHash.set(hashKey, id);
    this.state.nextIdId++;
    return { ok: true, value: id };
  }

  getIdentity(id: number): Identity | null {
    return this.state.identities.get(id) || null;
  }

  updateIdentity(id: number, updateName: string, updateLocation: string): Result<boolean> {
    const identity = this.state.identities.get(id);
    if (!identity) return { ok: false, value: false };
    if (identity.owner !== this.caller) return { ok: false, value: false };
    if (!updateName || updateName.length > 100) return { ok: false, value: false };
    if (!updateLocation || updateLocation.length > 100) return { ok: false, value: false };
    const updated: Identity = {
      ...identity,
      name: updateName,
      location: updateLocation,
      timestamp: this.blockHeight,
    };
    this.state.identities.set(id, updated);
    this.state.identityUpdates.set(id, {
      updateName,
      updateLocation,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  getIdCount(): Result<number> {
    return { ok: true, value: this.state.nextIdId };
  }

  checkIdExistence(hash: Uint8Array): Result<boolean> {
    return { ok: true, value: this.state.identitiesByHash.has(hash.toString()) };
  }

  verifyIdentity(id: number, providedHash: Uint8Array): Result<boolean> {
    const identity = this.state.identities.get(id);
    if (!identity) return { ok: false, value: false };
    if (identity.hash.toString() !== providedHash.toString() || !identity.status || this.blockHeight >= identity.expiry) {
      return { ok: false, value: false };
    }
    return { ok: true, value: true };
  }

  revokeIdentity(id: number): Result<boolean> {
    const identity = this.state.identities.get(id);
    if (!identity) return { ok: false, value: false };
    if (identity.owner !== this.caller && identity.issuer !== this.caller) return { ok: false, value: false };
    const updated: Identity = { ...identity, status: false };
    this.state.identities.set(id, updated);
    return { ok: true, value: true };
  }

  renewIdentity(id: number, newExpiry: number): Result<boolean> {
    const identity = this.state.identities.get(id);
    if (!identity) return { ok: false, value: false };
    if (identity.owner !== this.caller) return { ok: false, value: false };
    if (newExpiry <= this.blockHeight) return { ok: false, value: false };
    const updated: Identity = { ...identity, expiry: newExpiry };
    this.state.identities.set(id, updated);
    return { ok: true, value: true };
  }
}

describe("IdentityRegistry", () => {
  let contract: IdentityRegistryMock;

  beforeEach(() => {
    contract = new IdentityRegistryMock();
    contract.reset();
  });

  it("registers an identity successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    const result = contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const identity = contract.getIdentity(0);
    expect(identity?.name).toBe("John Doe");
    expect(identity?.dob).toBe(1234567890);
    expect(identity?.location).toBe("Camp X");
    expect(identity?.idType).toBe("refugee");
    expect(identity?.expiry).toBe(9999999999);
    expect(identity?.status).toBe(true);
    expect(identity?.category).toBe("standard");
    expect(identity?.level).toBe(3);
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate identity hashes", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    const result = contract.registerIdentity(
      hash,
      "Jane Doe",
      9876543210,
      biometricHash,
      "Camp Y",
      "displaced",
      8888888888,
      "ST3VERIFIER",
      proof,
      "high-risk",
      4,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ID_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2FAKE";
    contract.authorities = new Set();
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    const result = contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("parses identity name with Clarity", () => {
    const cv = stringUtf8CV("John Doe");
    expect(cv.value).toBe("John Doe");
  });

  it("rejects identity registration without authority contract", () => {
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    const result = contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_AUTHORITY_NOT_VERIFIED);
  });

  it("rejects invalid hash length", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(31).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    const result = contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_HASH);
  });

  it("rejects invalid name", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    const result = contract.registerIdentity(
      hash,
      "",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_NAME);
  });

  it("rejects invalid id type", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    const result = contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "invalid",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ID_TYPE);
  });

  it("updates an identity successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    const result = contract.updateIdentity(0, "Jane Doe", "Camp Y");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const identity = contract.getIdentity(0);
    expect(identity?.name).toBe("Jane Doe");
    expect(identity?.location).toBe("Camp Y");
    const update = contract.state.identityUpdates.get(0);
    expect(update?.updateName).toBe("Jane Doe");
    expect(update?.updateLocation).toBe("Camp Y");
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent identity", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.updateIdentity(99, "Jane Doe", "Camp Y");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-owner", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateIdentity(0, "Jane Doe", "Camp Y");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets registration fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.registrationFee).toBe(1000);
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects registration fee change without authority contract", () => {
    const result = contract.setRegistrationFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct id count", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash1 = new Uint8Array(32).fill(1);
    const biometricHash1 = new Uint8Array(32).fill(2);
    const proof1 = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash1,
      "John Doe",
      1234567890,
      biometricHash1,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof1,
      "standard",
      3,
      "ST4ISSUER"
    );
    const hash2 = new Uint8Array(32).fill(4);
    const biometricHash2 = new Uint8Array(32).fill(5);
    const proof2 = new Uint8Array(64).fill(6);
    contract.registerIdentity(
      hash2,
      "Jane Doe",
      9876543210,
      biometricHash2,
      "Camp Y",
      "displaced",
      8888888888,
      "ST3VERIFIER",
      proof2,
      "high-risk",
      4,
      "ST4ISSUER"
    );
    const result = contract.getIdCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks id existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    const result = contract.checkIdExistence(hash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const fakeHash = new Uint8Array(32).fill(9);
    const result2 = contract.checkIdExistence(fakeHash);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("parses identity parameters with Clarity types", () => {
    const name = stringUtf8CV("John Doe");
    const dob = uintCV(1234567890);
    const level = uintCV(3);
    expect(name.value).toBe("John Doe");
    expect(dob.value).toEqual(BigInt(1234567890));
    expect(level.value).toEqual(BigInt(3));
  });

  it("rejects identity registration with empty name", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    const result = contract.registerIdentity(
      hash,
      "",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_NAME);
  });

  it("rejects identity registration with max ids exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxIds = 1;
    const hash1 = new Uint8Array(32).fill(1);
    const biometricHash1 = new Uint8Array(32).fill(2);
    const proof1 = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash1,
      "John Doe",
      1234567890,
      biometricHash1,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof1,
      "standard",
      3,
      "ST4ISSUER"
    );
    const hash2 = new Uint8Array(32).fill(4);
    const biometricHash2 = new Uint8Array(32).fill(5);
    const proof2 = new Uint8Array(64).fill(6);
    const result = contract.registerIdentity(
      hash2,
      "Jane Doe",
      9876543210,
      biometricHash2,
      "Camp Y",
      "displaced",
      8888888888,
      "ST3VERIFIER",
      proof2,
      "high-risk",
      4,
      "ST4ISSUER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_IDS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });

  it("rejects invalid authority contract", () => {
    const result = contract.setAuthorityContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("verifies identity successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    const result = contract.verifyIdentity(0, hash);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });

  it("rejects verification with invalid hash", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    const fakeHash = new Uint8Array(32).fill(9);
    const result = contract.verifyIdentity(0, fakeHash);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("revokes identity successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    const result = contract.revokeIdentity(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const identity = contract.getIdentity(0);
    expect(identity?.status).toBe(false);
  });

  it("rejects revocation by unauthorized caller", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    contract.caller = "ST5UNAUTH";
    const result = contract.revokeIdentity(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("renews identity successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    const result = contract.renewIdentity(0, 11111111111);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const identity = contract.getIdentity(0);
    expect(identity?.expiry).toBe(11111111111);
  });

  it("rejects renewal with invalid expiry", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    contract.blockHeight = 10000000000;
    const result = contract.renewIdentity(0, 9999999999);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects verification for expired identity", () => {
    contract.setAuthorityContract("ST2TEST");
    const hash = new Uint8Array(32).fill(1);
    const biometricHash = new Uint8Array(32).fill(2);
    const proof = new Uint8Array(64).fill(3);
    contract.registerIdentity(
      hash,
      "John Doe",
      1234567890,
      biometricHash,
      "Camp X",
      "refugee",
      9999999999,
      "ST3VERIFIER",
      proof,
      "standard",
      3,
      "ST4ISSUER"
    );
    contract.blockHeight = 10000000000;
    const result = contract.verifyIdentity(0, hash);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});