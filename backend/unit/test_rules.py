from types import SimpleNamespace as Obj

import pytest
from app.schemas.auth import validate_password
from app.schemas.taxonomy import CategoryCreate
from app.services.entries import access_of, html_to_text


@pytest.mark.parametrize('value,ok', [
    ('a1'*3+'a', False), ('a1'*4, True), ('Я1'*32, True),
    ('a1'*32+'a', False), ('a'*8, False), ('1'*8, False)
], ids=['U01','U02','U03','U04','U05','U06'])
def test_password(value, ok):
    if ok:
        assert validate_password(value) == value
    else:
        with pytest.raises(ValueError):
            validate_password(value)


@pytest.mark.parametrize('name,color,expected', [
    (' ', 'red', None), (' A ', 'blue', 'A'), ('A'*50, 'green', 'A'*50),
    ('A'*51, 'red', None), ('A', 'black', None), ('A', None, 'A')
], ids=['V01','V02','V03','V04','V05','V06'])
def test_category(name, color, expected):
    if expected is None:
        with pytest.raises(ValueError):
            CategoryCreate(name=name, color=color)
    else:
        c = CategoryCreate(name=name, color=color)
        assert (c.name, c.color) == (expected, color)


@pytest.mark.parametrize('raw,plain', [
    ('', ''), ('  А   Б ', 'А Б'), ('<p>А</p><p>Б</p>', 'А Б'),
    ('А<br/>Б &amp; В', 'А Б & В'), ('сло<b>во</b>', 'слово')
], ids=['H01','H02','H03','H04','H05'])
def test_index(raw, plain):
    assert html_to_text(raw) == plain


@pytest.mark.parametrize('user,result', [
    (None, None), (Obj(id=1), 'owner'), (Obj(id=2), None)
], ids=['R01','R02','R03'])
def test_access(user, result):
    assert access_of(Obj(user_id=1, shares=[]), user) == result
