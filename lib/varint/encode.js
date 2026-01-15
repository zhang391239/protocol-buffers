module.exports = encode

var MSB = 0x80
  , REST = 0x7F
  , MSBALL = ~REST
  , INT = Math.pow(2, 31)

function encode(num, out, offset) {
  if (typeof num === 'bigint') {
    out = out || []
    offset = offset || 0
    var oldOffset = offset

    while(num >= INT) {
      out[offset++] = Number(num & BigInt(0xFF)) | MSB
      num /= 128n
    }
    var numberNum = Number(num)
    while(numberNum & MSBALL) {
      out[offset++] = (numberNum & 0xFF) | MSB
      numberNum >>>= 7
    }
    out[offset] = numberNum | 0
  
    encode.bytes = offset - oldOffset + 1

    return out
  }

  out = out || []
  offset = offset || 0
  var oldOffset = offset

  while(num >= INT) {
    out[offset++] = (num & 0xFF) | MSB
    num /= 128
  }
  while(num & MSBALL) {
    out[offset++] = (num & 0xFF) | MSB
    num >>>= 7
  }
  out[offset] = num | 0
  
  encode.bytes = offset - oldOffset + 1
  
  return out
}
