(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-HASH u101)
(define-constant ERR-INVALID-NAME u102)
(define-constant ERR-INVALID-DOB u103)
(define-constant ERR-INVALID-BIOMETRIC u104)
(define-constant ERR-INVALID-LOCATION u105)
(define-constant ERR-ID-ALREADY-EXISTS u106)
(define-constant ERR-ID-NOT-FOUND u107)
(define-constant ERR-INVALID-TIMESTAMP u108)
(define-constant ERR-AUTHORITY-NOT-VERIFIED u109)
(define-constant ERR-INVALID-STATUS u110)
(define-constant ERR-INVALID-EXPIRY u111)
(define-constant ERR-UPDATE-NOT-ALLOWED u112)
(define-constant ERR-INVALID-UPDATE-PARAM u113)
(define-constant ERR-MAX-IDS-EXCEEDED u114)
(define-constant ERR-INVALID-ID-TYPE u115)
(define-constant ERR-INVALID-VERIFIER u116)
(define-constant ERR-INVALID-PROOF u117)
(define-constant ERR-INVALID-CATEGORY u118)
(define-constant ERR-INVALID-LEVEL u119)
(define-constant ERR-INVALID-ISSUER u120)
(define-data-var next-id-id uint u0)
(define-data-var max-ids uint u1000000)
(define-data-var registration-fee uint u500)
(define-data-var authority-contract (optional principal) none)
(define-map identities
  uint
  {
    hash: (buff 32),
    name: (string-utf8 100),
    dob: uint,
    biometric-hash: (buff 32),
    location: (string-utf8 100),
    timestamp: uint,
    owner: principal,
    id-type: (string-utf8 50),
    expiry: uint,
    status: bool,
    verifier: principal,
    proof: (buff 64),
    category: (string-utf8 20),
    level: uint,
    issuer: principal
  }
)
(define-map identities-by-hash
  (buff 32)
  uint)
(define-map identity-updates
  uint
  {
    update-name: (string-utf8 100),
    update-location: (string-utf8 100),
    update-timestamp: uint,
    updater: principal
  }
)
(define-read-only (get-identity (id uint))
  (map-get? identities id)
)
(define-read-only (get-identity-updates (id uint))
  (map-get? identity-updates id)
)
(define-read-only (is-identity-registered (hash (buff 32)))
  (is-some (map-get? identities-by-hash hash))
)
(define-private (validate-hash (h (buff 32)))
  (if (is-eq (len h) u32)
      (ok true)
      (err ERR-INVALID-HASH))
)
(define-private (validate-name (n (string-utf8 100)))
  (if (and (> (len n) u0) (<= (len n) u100))
      (ok true)
      (err ERR-INVALID-NAME))
)
(define-private (validate-dob (d uint))
  (if (> d u0)
      (ok true)
      (err ERR-INVALID-DOB))
)
(define-private (validate-biometric (b (buff 32)))
  (if (is-eq (len b) u32)
      (ok true)
      (err ERR-INVALID-BIOMETRIC))
)
(define-private (validate-location (l (string-utf8 100)))
  (if (and (> (len l) u0) (<= (len l) u100))
      (ok true)
      (err ERR-INVALID-LOCATION))
)
(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)
(define-private (validate-id-type (t (string-utf8 50)))
  (if (or (is-eq t "refugee") (is-eq t "displaced") (is-eq t "asylum"))
      (ok true)
      (err ERR-INVALID-ID-TYPE))
)
(define-private (validate-expiry (e uint))
  (if (> e block-height)
      (ok true)
      (err ERR-INVALID-EXPIRY))
)
(define-private (validate-verifier (v principal))
  (if (not (is-eq v 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-INVALID-VERIFIER))
)
(define-private (validate-proof (p (buff 64)))
  (if (is-eq (len p) u64)
      (ok true)
      (err ERR-INVALID-PROOF))
)
(define-private (validate-category (c (string-utf8 20)))
  (if (or (is-eq c "high-risk") (is-eq c "standard") (is-eq c "temporary"))
      (ok true)
      (err ERR-INVALID-CATEGORY))
)
(define-private (validate-level (lv uint))
  (if (<= lv u5)
      (ok true)
      (err ERR-INVALID-LEVEL))
)
(define-private (validate-issuer (i principal))
  (if (not (is-eq i 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-INVALID-ISSUER))
)
(define-private (validate-principal (p principal))
  (if (not (is-eq p 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-NOT-AUTHORIZED))
)
(define-public (set-authority-contract (contract-principal principal))
  (begin
    (try! (validate-principal contract-principal))
    (asserts! (is-none (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set authority-contract (some contract-principal))
    (ok true)
  )
)
(define-public (set-max-ids (new-max uint))
  (begin
    (asserts! (> new-max u0) (err ERR-MAX-IDS-EXCEEDED))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set max-ids new-max)
    (ok true)
  )
)
(define-public (set-registration-fee (new-fee uint))
  (begin
    (asserts! (>= new-fee u0) (err ERR-INVALID-UPDATE-PARAM))
    (asserts! (is-some (var-get authority-contract)) (err ERR-AUTHORITY-NOT-VERIFIED))
    (var-set registration-fee new-fee)
    (ok true)
  )
)
(define-public (register-identity
  (hash (buff 32))
  (name (string-utf8 100))
  (dob uint)
  (biometric-hash (buff 32))
  (location (string-utf8 100))
  (id-type (string-utf8 50))
  (expiry uint)
  (verifier principal)
  (proof (buff 64))
  (category (string-utf8 20))
  (level uint)
  (issuer principal)
)
  (let (
        (next-id (var-get next-id-id))
        (current-max (var-get max-ids))
        (authority (var-get authority-contract))
      )
    (asserts! (< next-id current-max) (err ERR-MAX-IDS-EXCEEDED))
    (try! (validate-hash hash))
    (try! (validate-name name))
    (try! (validate-dob dob))
    (try! (validate-biometric biometric-hash))
    (try! (validate-location location))
    (try! (validate-id-type id-type))
    (try! (validate-expiry expiry))
    (try! (validate-verifier verifier))
    (try! (validate-proof proof))
    (try! (validate-category category))
    (try! (validate-level level))
    (try! (validate-issuer issuer))
    (asserts! (is-none (map-get? identities-by-hash hash)) (err ERR-ID-ALREADY-EXISTS))
    (let ((authority-recipient (unwrap! authority (err ERR-AUTHORITY-NOT-VERIFIED))))
      (try! (stx-transfer? (var-get registration-fee) tx-sender authority-recipient))
    )
    (map-set identities next-id
      {
        hash: hash,
        name: name,
        dob: dob,
        biometric-hash: biometric-hash,
        location: location,
        timestamp: block-height,
        owner: tx-sender,
        id-type: id-type,
        expiry: expiry,
        status: true,
        verifier: verifier,
        proof: proof,
        category: category,
        level: level,
        issuer: issuer
      }
    )
    (map-set identities-by-hash hash next-id)
    (var-set next-id-id (+ next-id u1))
    (print { event: "identity-registered", id: next-id })
    (ok next-id)
  )
)
(define-public (update-identity
  (id-id uint)
  (update-name (string-utf8 100))
  (update-location (string-utf8 100))
)
  (let ((identity (map-get? identities id-id)))
    (match identity
      i
        (begin
          (asserts! (is-eq (get owner i) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-name update-name))
          (try! (validate-location update-location))
          (map-set identities id-id
            {
              hash: (get hash i),
              name: update-name,
              dob: (get dob i),
              biometric-hash: (get biometric-hash i),
              location: update-location,
              timestamp: block-height,
              owner: (get owner i),
              id-type: (get id-type i),
              expiry: (get expiry i),
              status: (get status i),
              verifier: (get verifier i),
              proof: (get proof i),
              category: (get category i),
              level: (get level i),
              issuer: (get issuer i)
            }
          )
          (map-set identity-updates id-id
            {
              update-name: update-name,
              update-location: update-location,
              update-timestamp: block-height,
              updater: tx-sender
            }
          )
          (print { event: "identity-updated", id: id-id })
          (ok true)
        )
      (err ERR-ID-NOT-FOUND)
    )
  )
)
(define-public (get-id-count)
  (ok (var-get next-id-id))
)
(define-public (check-id-existence (hash (buff 32)))
  (ok (is-identity-registered hash))
)
(define-public (verify-identity (id uint) (provided-hash (buff 32)))
  (let ((identity (map-get? identities id)))
    (match identity
      i
        (if (and (is-eq (get hash i) provided-hash) (get status i) (< block-height (get expiry i)))
            (ok true)
            (err ERR-INVALID-STATUS))
      (err ERR-ID-NOT-FOUND)
    )
  )
)
(define-public (revoke-identity (id uint))
  (let ((identity (map-get? identities id)))
    (match identity
      i
        (begin
          (asserts! (or (is-eq (get owner i) tx-sender) (is-eq (get issuer i) tx-sender)) (err ERR-NOT-AUTHORIZED))
          (map-set identities id (merge i { status: false }))
          (print { event: "identity-revoked", id: id })
          (ok true)
        )
      (err ERR-ID-NOT-FOUND)
    )
  )
)
(define-public (renew-identity (id uint) (new-expiry uint))
  (let ((identity (map-get? identities id)))
    (match identity
      i
        (begin
          (asserts! (is-eq (get owner i) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-expiry new-expiry))
          (map-set identities id (merge i { expiry: new-expiry }))
          (print { event: "identity-renewed", id: id })
          (ok true)
        )
      (err ERR-ID-NOT-FOUND)
    )
  )
)