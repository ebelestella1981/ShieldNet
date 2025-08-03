;; Encrypted Messaging Contract
;; Clarity v2

;; Error codes
(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-MESSAGE-NOT-FOUND u101)
(define-constant ERR-NOT-RECIPIENT u102)
(define-constant ERR-ZERO-ADDRESS u103)

;; Constants
(define-constant MAX-MESSAGE-SIZE u1024)
(define-constant ZERO-ADDRESS 'SP000000000000000000002Q6VF78)

;; Admin & state variables
(define-data-var admin principal tx-sender)
(define-data-var message-counter uint u0)

;; Messages: id => { sender, recipient, content, timestamp, expired }
(define-map messages
  uint
  {
    sender: principal,
    recipient: principal,
    content: (string-ascii MAX-MESSAGE-SIZE),
    timestamp: uint,
    expired: bool
  }
)

;; Read receipts: id => { reader, read-at }
(define-map read-receipts
  uint
  {
    reader: principal,
    read-at: uint
  }
)

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: valid-address?
(define-private (valid-address? (addr principal))
  (not (is-eq addr ZERO-ADDRESS))
)

;; Transfer admin
(define-public (transfer-admin (new-admin principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (valid-address? new-admin) (err ERR-ZERO-ADDRESS))
    (var-set admin new-admin)
    (ok true)
  )
)

;; Send a message
(define-public (send-message (to principal) (encrypted-content (string-ascii MAX-MESSAGE-SIZE)))
  (begin
    (asserts! (valid-address? to) (err ERR-ZERO-ADDRESS))
    (let ((id (+ u1 (var-get message-counter))))
      (map-set messages
        id
        {
          sender: tx-sender,
          recipient: to,
          content: encrypted-content,
          timestamp: block-height,
          expired: false
        }
      )
      (var-set message-counter id)
      (ok id)
    )
  )
)

;; Read a message
(define-public (read-message (id uint))
  (match (map-get? messages id)
    some-message
      (begin
        (asserts! (is-eq tx-sender (get recipient some-message)) (err ERR-NOT-RECIPIENT))
        (map-set read-receipts id { reader: tx-sender, read-at: block-height })
        (ok (get content some-message))
      )
    (err ERR-MESSAGE-NOT-FOUND)
  )
)

;; Expire a message
(define-public (expire-message (id uint))
  (match (map-get? messages id)
    some-message
      (begin
        (asserts! (is-eq tx-sender (get sender some-message)) (err ERR-NOT-AUTHORIZED))
        (map-set messages id (merge some-message { expired: true }))
        (ok true)
      )
    (err ERR-MESSAGE-NOT-FOUND)
  )
)

;; Read-only: get message metadata
(define-read-only (get-message-metadata (id uint))
  (match (map-get? messages id)
    some-message
      (ok {
        sender: (get sender some-message),
        recipient: (get recipient some-message),
        timestamp: (get timestamp some-message),
        expired: (get expired some-message)
      })
    (err ERR-MESSAGE-NOT-FOUND)
  )
)

;; Read-only: get read receipt
(define-read-only (get-read-receipt (id uint))
  (match (map-get? read-receipts id)
    some-receipt
      (ok some-receipt)
    (err u404)
  )
)

;; Read-only: get message count
(define-read-only (get-message-count)
  (ok (var-get message-counter))
)

;; Read-only: get admin
(define-read-only (get-admin)
  (ok (var-get admin))
)
