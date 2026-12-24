#!/bin/zsh
# MacOS · 数据库数据归零快捷入口，仅校验并转交同一部件。
# shell: zsh
# 从当前脚本定位实施入口，拒绝替换链接。
SCRIPT_HOME="${0:A:h}"
main() {
    local folder="$SCRIPT_HOME"
    local package_dir="$folder/【MacOS】部署.command"
    local script="$package_dir/【MacOS】部署.command"
    [[ -d "$package_dir" && ! -L "$package_dir" && -f "$script" && ! -L "$script" ]] || { printf '入口缺失或类型错误：%s\n' "$script" >&2; exit 1; }
    case " $* " in
        *" --check "*|*" --plan "*|*" --help "*) exec /bin/zsh "$script" "$@" ;;
        *) exec /bin/zsh "$script" --reset "$@" ;;
    esac
}
main "$@"
