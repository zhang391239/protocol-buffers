var schema = require('protocol-buffers-schema')
var compile = require('./compile')

module.exports = function (protoOrDirList, opts) {
  if (!opts) opts = {}
  if (!protoOrDirList) throw new Error('Pass in a .proto string or list of names of directories containing .proto files')

  var sch = schema(protoOrDirList, opts)

  // to not make toString,toJSON enumarable we make a fire-and-forget prototype
  var Messages = function () {
    var self = this

    compile(sch, opts.encodings || {}).forEach(function (m) {
      self[m.name] = m.values || m
    })
  }

  Messages.prototype.toString = function () {
    return schema.stringify(sch)
  }

  Messages.prototype.toJSON = function () {
    return sch
  }

  return new Messages()
}
