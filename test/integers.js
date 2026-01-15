var tape = require('tape')
var fs = require('fs')
var protobuf = require('../')
var Integers = protobuf(fs.readFileSync(__dirname + '/test.proto')).Integers
var errors = require('../errors')

tape('integers encode + decode', function (t) {
  var b1 = Integers.encode({
    sint32: 1,
    sint64: 2,
    int32: 3,
    uint32: 4,
    int64: 5
  })

  var o1 = Integers.decode(b1)

  t.same(o1, {
    sint32: 1,
    sint64: 2,
    int32: 3,
    uint32: 4,
    int64: 5
  })

  t.end()
})

tape('integers encode + decode + negative', function (t) {
  var b1 = Integers.encode({
    sint32: -1,
    sint64: -2,
    int32: -3,
    uint32: 0,
    int64: -1 * Math.pow(2, 52) - 5
  })

  var o1 = Integers.decode(b1)

  t.same(o1, {
    sint32: -1,
    sint64: -2,
    int32: -3,
    uint32: 0,
    int64: -1 * Math.pow(2, 52) - 5
  })

  t.end()
})

tape('uint32 range check', function (t) {
  try {
    Integers.encode({
      uint32: -1
    })
    t.fail('Should throw uin32 negative range error')
  } catch (err) {
    t.ok(err instanceof errors.RangeError, 'uint32 negative range error')
  }

  try {
    Integers.encode({
      uint32: Math.pow(2, 32)
    })
    t.fail('Should throw uin32 max range error')
  } catch (err) {
    t.ok(err instanceof errors.RangeError, 'uint32 max range error')
  }

  t.end()
})

tape('int32 range check', function (t) {
  try {
    Integers.encode({
      int32: Math.pow(2, 32)
    })
    t.fail('Should throw int32 max range error')
  } catch (err) {
    t.ok(err instanceof errors.RangeError, 'int32 max range error')
  }

  try {
    Integers.encode({
      int32: -Math.pow(2, 32)
    })
    t.fail('Should throw int32 min range error')
  } catch (err) {
    t.ok(err instanceof errors.RangeError, 'int32 min range error')
  }

  t.end()
})

tape('int64 range check', function (t) {
  try {
    Integers.encode({
      int64: Math.pow(2, 63)
    })
    t.fail('Should throw int64 safe max range error')
  } catch (err) {
    t.ok(err instanceof errors.RangeError, 'int64 safe max range error')
  }

  try {
    Integers.encode({
      int64: -Math.pow(2, 63)
    })
    t.fail('Should throw int64 safe min range error')
  } catch (err) {
    t.ok(err instanceof errors.RangeError, 'int64 safe min range error')
  }

  t.end()
})
