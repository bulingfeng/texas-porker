import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'

// Only for an isolated server whose initial admin password is still on disk.
export async function issuer(base, dir) {
  async function post(path, data, cookie = '') {
    const response = await fetch(base + '/api/admin/' + path, {
      method: 'POST', headers: {'Content-Type':'application/json',cookie,Origin:base},
      body: JSON.stringify(data)
    })
    assert.equal(response.status, 200, path)
    return response
  }
  const password = (await readFile(join(dir,'admin-password'),'utf8')).trim()
  const login = await post('login',{password})
  const cookie = login.headers.get('set-cookie').split(';')[0]
  return async () => {
    const {code} = await (await post('invite',{},cookie)).json()
    assert.match(code,/^[0-9]{6}$/)
    return code
  }
}
