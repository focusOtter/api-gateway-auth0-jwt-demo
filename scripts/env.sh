# shellcheck shell=bash

load_dotenv() {
  local file="$1"
  local line key value first last
  [[ -f "$file" ]] || return 0
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ -z "$line" || "$line" == \#* || "$line" != *=* ]] && continue
    key="${line%%=*}"
    value="${line#*=}"
    [[ "$key" =~ ^[A-Za-z_][A-Za-z0-9_]*$ ]] || continue
    if ((${#value} >= 2)); then
      first="${value:0:1}"
      last="${value: -1}"
      if [[ ( "$first" == '"' || "$first" == "'" ) && "$last" == "$first" ]]; then
        value="${value:1:${#value}-2}"
      fi
    fi
    if [[ -z "${!key+x}" ]]; then
      printf -v "$key" '%s' "$value"
      export "$key"
    fi
  done < "$file"
}
