var tape = require('tape')
var fs = require('fs')
var protobuf = require('../')
var model = protobuf(fs.readFileSync(__dirname + '/map-ext.proto'))
var Map = model.Map
var MapWithIntKey = model.MapWithIntKey

tape('map encode + decode', function (t) {
  var doc = {
    foo: {
      hello: 'world',
      good: 'bye'
    },
    bar: {
      hello: 'world',
      so: 'so'
    },
    empty: {}
  }

  var b1 = Map.encode({foo: doc})
  var o1 = Map.decode(b1)

  t.same(o1.foo, doc)
  t.end()
})

tape('map with int key encode + decode', function (t) {
  var doc = {
    '-1': 'koo',
    1: 'foo',
    2: 'bar'
  }

  var b1 = MapWithIntKey.encode({foo: doc})
  var o1 = MapWithIntKey.decode(b1)

  t.same(o1.foo, doc)
  t.end()
})
