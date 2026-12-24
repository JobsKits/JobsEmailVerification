#!/bin/bash
# Linux · 数据库数据归零快捷入口，仅校验并转交同一部件。
# shell: bash
# 从当前脚本定位实施入口，拒绝替换链接。
main() {
    local folder="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
    local package_dir="$folder/【Linux】部署.sh"
    local script="$package_dir/【Linux】部署.sh"
    [[ -d "$package_dir" && ! -L "$package_dir" && -f "$script" && ! -L "$script" ]] || { printf '入口缺失或类型错误：%s\n' "$script" >&2; exit 1; }
    case " $* " in
        *" --check "*|*" --plan "*|*" --help "*) exec /bin/bash "$script" "$@" ;;
        *) exec /bin/bash "$script" --reset "$@" ;;
    esac
}
main "$@"
