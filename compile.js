/* eslint-disable no-spaced-func */
/* eslint-disable no-unexpected-multiline */
var encodings = require('./encodings')
var varint = require('./lib/varint')
var genobj = require('generate-object-property')
var genfun = require('generate-function')
var util = require('util')

var skip = function (type, buffer, offset) {
  switch (type) {
    case 0:
      varint.decode(buffer, offset)
      return offset + varint.decode.bytes

    case 1:
      return offset + 8

    case 2:
      var len = varint.decode(buffer, offset)
      return offset + varint.decode.bytes + len

    case 3:
    case 4:
      throw new Error('Groups are not supported')

    case 5:
      return offset + 4
  }

  throw new Error('Unknown wire type: ' + type)
}

var defined = function (val) {
  return val !== null && val !== undefined && (typeof val !== 'number' || !isNaN(val))
}

var isString = function (def) {
  try {
    return !!def && typeof JSON.parse(def) === 'string'
  } catch (err) {
    return false
  }
}

var decodeUnknownObject = function (buffer, start, end) {
  decodeUnknownObject.bytes = end - start
  return null
}

var defaultValue = function (f, def) {
  if (f.options.map) return '{}'
  if (f.repeated) return '[]'
  // Select type is all object type
  if (f.select) return 'null'

  switch (f.type) {
    case 'string':
      return isString(def) ? def : '""'

    case 'bool':
      if (def === 'true') return 'true'
      return 'false'

    case 'float':
    case 'double':
    case 'sfixed32':
    case 'sfixed64':
    case 'fixed32':
    case 'fixed64':
    case 'varint':
    case 'enum':
    case 'uint64':
    case 'uint32':
    case 'int64':
    case 'int32':
    case 'sint64':
    case 'sint32':
      return '' + Number(def || 0)

    default:
      return 'null'
  }
}

module.exports = function (schema, extraEncodings) {
  var messages = {}
  var enums = {}
  var cache = {}

  var visit = function (schema, prefix) {
    if (schema.enums) {
      schema.enums.forEach(function (e) {
        e.id = prefix + (prefix ? '.' : '') + e.name
        enums[e.id] = e
        visit(e, e.id)
      })
    }
    if (schema.messages) {
      schema.messages.forEach(function (m) {
        m.id = prefix + (prefix ? '.' : '') + m.name
        messages[m.id] = m
        visit(m, m.id)
      })
    }
  }

  visit(schema, '')

  var compileEnum = function (e) {
    var conditions = Object.keys(e.values)
      .map(function (k) {
        return 'val !== ' + parseInt(e.values[k].value, 10)
      })
      .join(' && ')

    if (!conditions) conditions = 'true'

    // Temporal workaround
    var enumValues = {}
    for (var enumKey in e.values) {
      enumValues[enumKey] = parseInt(e.values[enumKey].value, 10)
    }

    var encode = genfun()
      ('function encode (val, buf, offset) {')
        // Temporal workaround
        ('var origVal = val')
        ('val = isFinite(val) ? val : enumValues[val]')
        ('if (%s) throw new Error("Invalid enum value: "+origVal)', conditions)
        ('varint.encode(val, buf, offset)')
        ('encode.bytes = varint.encode.bytes')
        ('return buf')
      ('}')
      .toFunction({
        varint: varint,
        enumValues: enumValues
      })

    var decode = genfun()
      ('function decode (buf, offset) {')
        ('var val = varint.decode(buf, offset)')
        ('if (%s) throw new Error("Invalid enum value: "+val)', conditions)
        ('decode.bytes = varint.decode.bytes')
        ('return val')
      ('}')
      .toFunction({
        varint: varint
      })

    // Temporal workaround
    var encodingLength = genfun()
      ('function encodingLength (val) {')
        ('val = isFinite(val) ? val : enumValues[val]')
        ('return varint.encodingLength(val)')
      ('}')
      .toFunction({
        varint: varint,
        enumValues: enumValues
      })
    var ret = encodings.make(0, encode, decode, encodingLength)
    ret.enum = true
    ret.values = e.values
    ret.name = e.name
    return ret
  }

  var compileMessage = function (m, exports) {
    m.messages.forEach(function (nested) {
      exports[nested.name] = resolve(nested.name, m.id)
    })

    m.enums.forEach(function (val) {
      exports[val.name] = val.values
    })

    exports.type = 2
    exports.message = true
    exports.name = m.name

    var oneofs = {}

    m.fields.forEach(function (f) {
      if (!f.oneof) return
      if (!oneofs[f.oneof]) oneofs[f.oneof] = []
      oneofs[f.oneof].push(f.name)
    })

    var enc = m.fields.map(function (f, index) {
      if (f.select) {
        var refEncoder
        for (var refIndex = 0; refIndex < index; ++refIndex) {
          if (m.fields[refIndex].name === f.select.ref) {
            refEncoder = resolve(m.fields[refIndex].type, m.id)
            break
          }
        }
        if (!refEncoder) {
          throw new Error('select ref field should be ahead of select since I am lazy')
        }
        var encWrap = {
          type: 2,
          message: true
        }
        for (var key in f.select.types) {
          var refkey = key
          if (refEncoder.enum) {
            if (isFinite(refkey)) {
              var found = false
              for (var enumKey in refEncoder.values) {
                if (Number(refEncoder.values[enumKey].value) === refkey) {
                  found = true
                  break
                }
              }
              if (!found) {
                throw new Error('select ref value(' + refkey + ') is not member of enum(' + refEncoder.name + ')')
              }
            } else {
              if (!refEncoder.values[key]) {
                throw new Error('select ref value(' + refkey + ') is not member of enum(' + refEncoder.name + ')')
              }
              refkey = refEncoder.values[key].value
            }
          }
          if (!isFinite(refkey)) {
            throw new Error('select ref value should be integer since I am lazy')
          }
          encWrap[refkey] = resolve(f.select.types[key], m.id)
          if (!encWrap[refkey].message) {
            throw new Error('All select type should be message type:' + f.select.types[key])
          }
        }
        return encWrap
      }
      return resolve(f.type, m.id)
    })

    var forEach = function (fn) {
      for (var i = 0; i < enc.length; i++) fn(enc[i], m.fields[i], genobj('obj', m.fields[i].name), i)
    }

    var encFuncName = function (i, field) {
      var encFunc = util.format('enc[%d]', i)
      if (field.select) {
        encFunc = util.format('%s[%s]', encFunc, genobj('obj', field.select.ref))
      }
      return encFunc
    }

    // compile encodingLength

    var encodingLength = genfun()
      ('function encodingLength (obj) {')
        ('var length = 0;')

    Object.keys(oneofs).forEach(function (name) {
      var msg = JSON.stringify('only one of the properties defined in oneof ' + name + ' can be set')
      var cnt = oneofs[name]
        .map(function (prop) {
          return '+defined(' + genobj('obj', prop) + ')'
        })
        .join(' + ')

      encodingLength('if ((%s) > 1) throw new Error(%s);', cnt, msg)
    })

    forEach(function (e, f, val, i) {
      var packed = f.repeated && f.options && f.options.packed && f.options.packed !== 'false'
      var hl = varint.encodingLength(f.tag << 3 | e.type)

      if (m.options && m.options.list) {
        val = 'obj'
      }

      var encFunc = encFuncName(i, f)
      if (f.select) {
        // Check if encFunc is defined.
        encodingLength('if (%s) {', encFunc)
      }

      if (f.required) encodingLength('if (!defined(%s)) throw new Error(%s)', val, JSON.stringify(f.name + ' is required'))
      else encodingLength('if (defined(%s)) {', val)

      if (f.options.map) {
        var keyValue = f.options.numberkey ? 'Number(tmp[i])' : 'tmp[i]'
        encodingLength()
          ('var tmp = Object.keys(%s);', val)
          ('for (var i = 0; i < tmp.length; i++) {')
          ('tmp[i] = {Key: %s, Value: %s[tmp[i]]};', keyValue, val)
          ('}')
        val = 'tmp'
      }

      if (packed) {
        encodingLength()
          ('var packedLen = 0;')
          ('for (var i = 0; i < %s.length; i++) {', val)
            ('if (!defined(%s)) continue;', val + '[i]')
            ('var len = %s.encodingLength(%s);', encFunc, val + '[i]')
            ('packedLen += len;')

        if (e.message) encodingLength('packedLen += varint.encodingLength(len);')

        encodingLength('}')
          ('if (packedLen) {')
            ('length += %d + packedLen + varint.encodingLength(packedLen);', hl)
          ('}')
      } else {
        if (f.repeated) {
          encodingLength('for (var i = 0; i < %s.length; i++) {', val)
          val += '[i]'
          encodingLength('if (!defined(%s)) continue;', val)
        }

        encodingLength('var len = %s.encodingLength(%s);', encFunc, val)
        if (e.message) encodingLength('length += varint.encodingLength(len);')
        encodingLength('length += %d + len;', hl)
        if (f.repeated) encodingLength('}')
      }

      if (!f.required) encodingLength('}')
      if (f.select) encodingLength('}')
    })

    encodingLength()
        ('return length;')
      ('}')

    encodingLength = encodingLength.toFunction({
      defined: defined,
      varint: varint,
      enc: enc
    })

    // compile encode

    var encode = genfun()
      ('function encode (obj, buf, offset) {')
        ('if (!offset) offset = 0;')
        ('if (!buf) buf = new Buffer(encodingLength(obj));')
        ('var oldOffset = offset;')

    Object.keys(oneofs).forEach(function (name) {
      var msg = JSON.stringify('only one of the properties defined in oneof ' + name + ' can be set')
      var cnt = oneofs[name]
        .map(function (prop) {
          return '+defined(' + genobj('obj', prop) + ')'
        })
        .join(' + ')

      encode('if ((%s) > 1) throw new Error(%s);', cnt, msg)
    })

    forEach(function (e, f, val, i) {
      if (m.options && m.options.list) {
        val = 'obj'
      }

      var encFunc = encFuncName(i, f)
      if (f.select) {
        // Check if encFunc is defined.
        encode('if (%s) {', encFunc)
      }

      if (f.required) encode('if (!defined(%s)) throw new Error(%s);', val, JSON.stringify(f.name + ' is required'))
      else encode('if (defined(%s)) {', val)

      var packed = f.repeated && f.options && f.options.packed && f.options.packed !== 'false'
      var p = varint.encode(f.tag << 3 | 2)
      var h = varint.encode(f.tag << 3 | e.type)
      var j

      if (f.options.map) {
        var keyValue = f.options.numberkey ? 'Number(tmp[i])' : 'tmp[i]'
        encode()
          ('var tmp = Object.keys(%s);', val)
          ('for (var i = 0; i < tmp.length; i++) {')
          ('tmp[i] = {Key: %s, Value: %s[tmp[i]]};', keyValue, val)
          ('}')
        val = 'tmp'
      }

      if (packed) {
        encode()
          ('var packedLen = 0;')
          ('for (var i = 0; i < %s.length; i++) {', val)
            ('if (!defined(%s)) continue;', val + '[i]')
            ('packedLen += %s.encodingLength(%s);', encFunc, val + '[i]')
          ('}')

        encode('if (packedLen) {')
        for (j = 0; j < p.length; j++) encode('buf[offset++] = %d;', p[j])
        encode('varint.encode(packedLen, buf, offset);')
        encode('offset += varint.encode.bytes;')
        encode('}')
      }

      if (f.repeated) {
        encode('for (var i = 0; i < %s.length; i++) {', val)
        val += '[i]'
        encode('if (!defined(%s)) continue;', val)
      }

      if (!packed) for (j = 0; j < h.length; j++) encode('buf[offset++] = %d;', h[j])

      if (e.message) {
        encode('varint.encode(%s.encodingLength(%s), buf, offset);', encFunc, val)
        encode('offset += varint.encode.bytes;')
      }

      encode('%s.encode(%s, buf, offset);', encFunc, val)
      encode('offset += %s.encode.bytes;', encFunc)

      if (f.repeated) encode('}')
      if (!f.required) encode('}')
      if (f.select) encode('}')
    })

    encode()
        ('encode.bytes = offset - oldOffset;')
        ('return buf;')
      ('}')

    encode = encode.toFunction({
      encodingLength: encodingLength,
      defined: defined,
      varint: varint,
      enc: enc,
      Buffer: Buffer
    })

    // compile decode

    var invalid = m.fields
      .map(function (f, i) {
        return f.required && '!found' + i
      })
      .filter(function (f) {
        return f
      })
      .join(' || ')

    var decode = genfun()

    var objectKeys = []
    forEach(function (e, f) {
      var def = f.options && f.options.default
      var resolved = f.select ? null : resolve(f.type, m.id, false)
      var vals = resolved && resolved.values

      if (vals) { // is enum
        if (f.repeated) {
          objectKeys.push(genobj.property(f.name) + ': []')
        } else {
          def = (def && def in vals) ? vals[def] : vals[Object.keys(vals)[0]]
          objectKeys.push(genobj.property(f.name) + ': ' + parseInt(def.value || 0, 10))
        }
        return
      }

      objectKeys.push(genobj.property(f.name) + ': ' + defaultValue(f, def))
    })

    decode()
      ('function decode (buf, offset, end) {')
        ('if (!offset) offset = 0')
        ('if (!end) end = buf.length')
        ('if (!(end <= buf.length && offset <= buf.length)) throw new Error("Decoded message is not valid")')
        ('var oldOffset = offset')
        ('var decodeFunc')
        ('var obj = {')

    objectKeys.forEach(function (prop, i) {
      decode(prop + (i === objectKeys.length - 1 ? '' : ','))
    })

    decode('}')

    forEach(function (e, f, val, i) {
      if (f.required) decode('var found%d = false', i)
    })

    decode('while (true) {')
      ('if (end <= offset) {')
        (invalid && 'if (%s) throw new Error("Decoded message is not valid")', invalid)
        ('decode.bytes = offset - oldOffset')
        ('return obj' + ((m.options && m.options.list) ? '.value' : ''))
      ('}')
      ('var prefix = varint.decode(buf, offset)')
      ('offset += varint.decode.bytes')
      ('var tag = prefix >> 3')
      ('switch (tag) {')

    forEach(function (e, f, val, i) {
      var packed = f.repeated && f.options && f.options.packed && f.options.packed !== 'false'

      decode('case %d:', f.tag)

      if (f.oneof) {
        m.fields.forEach(function (otherField) {
          if (otherField.oneof === f.oneof && f.name !== otherField.name) {
            decode('delete %s', genobj('obj', otherField.name))
          }
        })
      }

      if (packed) {
        decode()
          ('var packedEnd = varint.decode(buf, offset)')
          ('offset += varint.decode.bytes')
          ('packedEnd += offset')
          ('while (offset < packedEnd) {')
      }

      var encFunc = encFuncName(i, f)
      decode('decodeFunc = (%s) ? %s.decode : decodeUnknownObject', encFunc, encFunc)

      if (e.message) {
        decode('var len = varint.decode(buf, offset)')
        decode('offset += varint.decode.bytes')
        if (f.options.map) {
          decode('var tmp = decodeFunc(buf, offset, offset + len)')
          decode('%s[tmp.Key] = tmp.Value', val)
        } else if (f.repeated) {
          decode('%s.push(decodeFunc(buf, offset, offset + len))', val)
        } else {
          decode('%s = decodeFunc(buf, offset, offset + len)', val)
        }
      } else {
        if (f.repeated) {
          decode('%s.push(decodeFunc(buf, offset))', val)
        } else {
          decode('%s = decodeFunc(buf, offset)', val)
        }
      }

      decode('offset += decodeFunc.bytes')

      if (packed) decode('}')
      if (f.required) decode('found%d = true', i)
      decode('break')
    })

    decode()
          ('default:')
          ('offset = skip(prefix & 7, buf, offset)')
        ('}')
      ('}')
    ('}')

    decode = decode.toFunction({
      varint: varint,
      skip: skip,
      decodeUnknownObject: decodeUnknownObject,
      enc: enc
    })

    // end of compilation - return all the things

    encode.bytes = decode.bytes = 0

    exports.buffer = true
    exports.encode = encode
    exports.decode = decode
    exports.encodingLength = encodingLength

    return exports
  }

  var resolve = function (name, from, compile) {
    if (extraEncodings && extraEncodings[name]) return extraEncodings[name]
    if (encodings[name]) return encodings[name]

    var m = (from ? from + '.' + name : name).split('.')
      .map(function (part, i, list) {
        return list.slice(0, i).concat(name).join('.')
      })
      .reverse()
      .reduce(function (result, id) {
        return result || messages[id] || enums[id]
      }, null)

    if (compile === false) return m
    if (!m) throw new Error('Could not resolve ' + name)

    if (m.values) return compileEnum(m)
    return cache[m.id] || compileMessage(m, cache[m.id] = {})
  }

  return (schema.enums || []).concat((schema.messages || []).map(function (message) {
    return resolve(message.id)
  }))
}
