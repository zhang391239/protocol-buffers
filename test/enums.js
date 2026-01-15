var tape = require('tape')
var fs = require('fs')
var protobuf = require('../')
var messages = protobuf(fs.readFileSync(__dirname + '/test.proto'))

tape('enums', function (t) {
  var e = messages.FOO

  t.same(e, {A: {options: {}, value: 1}, B: {options: {}, value: 2}}, 'enum is defined')
  t.end()
})

tape('hex enums', function (t) {
  var e = messages.FOO_HEX

  t.same(e, {A: {options: {}, value: 1}, B: {options: {}, value: 2}}, 'enum is defined using hex')
  t.end()
})

tape('enum value with enum key', function (t) {
  var encoded = messages.Defaults.encode({ foo1: 'A' })
  var decoded = messages.Defaults.decode(encoded)

  t.same(decoded.foo1, messages.FOO.A.value)
  t.end()
})
